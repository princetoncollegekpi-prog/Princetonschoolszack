import { randomBytes } from "node:crypto";
import { and, asc, count, eq, isNull, or } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { auditLogs, campusMemberships, cbtExamQuestions, cbtExaminations, cbtQuestionBanks, cbtQuestionKeys, cbtQuestions, classArms, classSubjects, profiles, schoolClasses, staff, subjects, teacherAssignments } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Identity = NonNullable<Awaited<ReturnType<typeof getPortalIdentity>>>;
const managerRole = (role: string) => ["super_admin", "head_of_campus", "campus_admin", "teacher"].includes(role);
const text = (value: unknown, max = 500) => typeof value === "string" ? value.trim().slice(0, max) : "";
const validUuid = (value: string) => /^[0-9a-f-]{36}$/i.test(value);

async function teacherScope(identity: Identity) {
  if (identity.role !== "teacher") return null;
  if (!identity.campus) return [];
  const [teacher] = await db.select({ id: staff.id }).from(staff)
    .where(and(eq(staff.profileId, identity.profile.id), eq(staff.campusId, identity.campus.id), eq(staff.active, true))).limit(1);
  if (!teacher) return [];
  return db.select({ classArmId: teacherAssignments.classArmId, subjectId: teacherAssignments.subjectId })
    .from(teacherAssignments).where(and(eq(teacherAssignments.staffId, teacher.id), eq(teacherAssignments.active, true)));
}

async function canUseClassSubject(identity: Identity, classArmId: string, subjectId: string) {
  if (!identity.campus) return false;
  const [allocation] = await db.select({ id: classArms.id }).from(classArms)
    .innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
    .innerJoin(classSubjects, eq(classSubjects.classArmId, classArms.id))
    .where(and(eq(classArms.id, classArmId), eq(classSubjects.subjectId, subjectId), eq(classSubjects.active, true), eq(classArms.active, true), eq(schoolClasses.active, true), eq(schoolClasses.campusId, identity.campus.id))).limit(1);
  if (!allocation) return false;
  if (identity.role !== "teacher") return true;
  const assigned = await teacherScope(identity);
  return Boolean(assigned?.some((item) => item.classArmId === classArmId && item.subjectId === subjectId));
}

async function managerFor(request: NextRequest) {
  const campusSlug = request.nextUrl.searchParams.get("campus") ?? "";
  const identity = await getPortalIdentity({ campusSlug });
  if (!identity || identity.profile.forcePasswordChange || !managerRole(identity.role) || !identity.campus) return null;
  return identity;
}

export async function GET(request: NextRequest) {
  const identity = await managerFor(request);
  if (!identity || !identity.campus) return NextResponse.json({ error: "Sign in with an authorised campus staff account." }, { status: 403 });
  const campus = identity.campus;
  try {
    const [arms, subjectRows, bankRows, examRows] = await Promise.all([
      db.select({ id: classArms.id, className: schoolClasses.name, armName: classArms.name })
        .from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
        .where(and(eq(schoolClasses.campusId, campus.id), eq(schoolClasses.active, true), eq(classArms.active, true)))
        .orderBy(asc(schoolClasses.sortOrder), asc(schoolClasses.name), asc(classArms.name)),
      db.select({ id: subjects.id, code: subjects.code, name: subjects.name })
        .from(subjects).where(and(or(isNull(subjects.campusId), eq(subjects.campusId, campus.id)), eq(subjects.active, true))).orderBy(asc(subjects.name)),
      db.select({ id: cbtQuestionBanks.id, name: cbtQuestionBanks.name, topic: cbtQuestionBanks.topic, classArmId: cbtQuestionBanks.classArmId, subjectId: cbtQuestionBanks.subjectId, className: schoolClasses.name, armName: classArms.name, subjectName: subjects.name, createdAt: cbtQuestionBanks.createdAt })
        .from(cbtQuestionBanks).innerJoin(subjects, eq(cbtQuestionBanks.subjectId, subjects.id)).leftJoin(classArms, eq(cbtQuestionBanks.classArmId, classArms.id)).leftJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
        .where(eq(cbtQuestionBanks.campusId, campus.id)).orderBy(asc(cbtQuestionBanks.name)),
      db.select({ id: cbtExaminations.id, title: cbtExaminations.title, examCode: cbtExaminations.examCode, classArmId: cbtExaminations.classArmId, className: schoolClasses.name, armName: classArms.name, durationMinutes: cbtExaminations.durationMinutes, opensAt: cbtExaminations.opensAt, closesAt: cbtExaminations.closesAt, published: cbtExaminations.published, showScoreImmediately: cbtExaminations.showScoreImmediately, bankId: cbtExaminations.bankId })
        .from(cbtExaminations).innerJoin(classArms, eq(cbtExaminations.classArmId, classArms.id)).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
        .where(eq(cbtExaminations.campusId, campus.id)).orderBy(asc(cbtExaminations.title)),
    ]);

    const banks = await Promise.all(bankRows.map(async (bank) => {
      const [questions] = await db.select({ total: count() }).from(cbtQuestions).where(eq(cbtQuestions.bankId, bank.id));
      return { ...bank, questionCount: questions?.total ?? 0 };
    }));
    const allowed = await teacherScope(identity);
    if (allowed) {
      const armSet = new Set(allowed.map((item) => item.classArmId));
      const subjectSet = new Set(allowed.map((item) => item.subjectId));
      return NextResponse.json({ arms: arms.filter((arm) => armSet.has(arm.id)), subjects: subjectRows.filter((subject) => subjectSet.has(subject.id)), banks: banks.filter((bank) => armSet.has(bank.classArmId || "") && subjectSet.has(bank.subjectId)), exams: examRows.filter((exam) => armSet.has(exam.classArmId)) });
    }

    return NextResponse.json({ arms, subjects: subjectRows, banks, exams: examRows });
  } catch {
    return NextResponse.json({ error: "CBT data could not be loaded." }, { status: 503 });
  }
}

type CbtQuestionType = "multiple_choice" | "true_false" | "theory";
function normalizeQuestion(raw: Record<string, unknown>, index: number) {
  if (raw.type !== "multiple_choice" && raw.type !== "true_false" && raw.type !== "theory") throw new Error(`Question ${index + 1}: type must be multiple_choice, true_false or theory.`);
  const type: CbtQuestionType = raw.type;
  const prompt = text(raw.prompt, 8000);
  const marks = Number(raw.marks ?? 1);
  const explanation = text(raw.explanation, 3000);
  let options: { id: string; text: string; imageUrl?: string }[] = [];
  if (type === "true_false") options = [{ id: "true", text: "True" }, { id: "false", text: "False" }];
  else if (Array.isArray(raw.options)) options = raw.options.slice(0, 12).map((option) => {
    const item = option as Record<string, unknown>;
    return { id: text(item.id, 32), text: text(item.text, 1000), ...(text(item.imageUrl, 1000) ? { imageUrl: text(item.imageUrl, 1000) } : {}) };
  }).filter((option) => option.id && option.text);
  const rawAnswerKey = text(raw.answerKey ?? raw.correctAnswer, 300);
  const answerKey = type === "true_false" ? rawAnswerKey.toLowerCase() : rawAnswerKey;
  if (!type) throw new Error(`Question ${index + 1}: type must be multiple_choice, true_false or theory.`);
  if (!prompt) throw new Error(`Question ${index + 1}: prompt is required.`);
  if (!Number.isFinite(marks) || marks <= 0 || marks > 100) throw new Error(`Question ${index + 1}: marks must be between 0 and 100.`);
  if (type === "multiple_choice" && options.length < 2) throw new Error(`Question ${index + 1}: provide at least two options.`);
  if (type !== "theory" && (!answerKey || !options.some((option) => option.id === answerKey))) throw new Error(`Question ${index + 1}: correctAnswer must match an option ID.`);
  const imageUrl = text(raw.imageUrl, 1500);
  if (imageUrl && !imageUrl.startsWith("https://") && !imageUrl.startsWith("data:image/")) throw new Error(`Question ${index + 1}: imageUrl must be HTTPS or an embedded data image.`);
  if (imageUrl.startsWith("data:image/") && imageUrl.length > 500_000) throw new Error(`Question ${index + 1}: embedded image exceeds the 500 KB limit.`);
  return { type, prompt, options, answerKey: answerKey || "", explanation, marks: marks.toFixed(2), imageUrl: imageUrl || null, topic: text(raw.topic, 120) };
}

export async function POST(request: NextRequest) {
  const identity = await managerFor(request);
  if (!identity || !identity.campus) return NextResponse.json({ error: "Sign in with an authorised campus staff account." }, { status: 403 });
  const campus = identity.campus;
  let body: { action?: unknown; bankId?: unknown; classArmId?: unknown; subjectId?: unknown; name?: unknown; topic?: unknown; questions?: unknown; title?: unknown; instructions?: unknown; durationMinutes?: unknown; examCode?: unknown; opensAt?: unknown; closesAt?: unknown; revealAnswersAt?: unknown; allowResume?: unknown; showScoreImmediately?: unknown; randomizeQuestions?: unknown; randomizeOptions?: unknown; examinationId?: unknown; published?: unknown };
  try {
    const size = Number(request.headers.get("content-length") ?? 0);
    if (size > 5_500_000) return NextResponse.json({ error: "Bulk question file exceeds the 5 MB request limit." }, { status: 413 });
    body = await request.json();
  } catch { return NextResponse.json({ error: "Submit a valid CBT request." }, { status: 400 }); }
  const action = text(body.action, 40);

  try {
    if (action === "create_bank") {
      const classArmId = text(body.classArmId, 50);
      const subjectId = text(body.subjectId, 50);
      const name = text(body.name, 160);
      const topic = text(body.topic, 120);
      if (!validUuid(classArmId) || !validUuid(subjectId) || name.length < 2) return NextResponse.json({ error: "Choose a class arm and subject, and enter a bank name." }, { status: 422 });
      if (!await canUseClassSubject(identity, classArmId, subjectId)) return NextResponse.json({ error: "That subject is not allocated to this class arm or staff assignment." }, { status: 403 });
      const [bank] = await db.insert(cbtQuestionBanks).values({ campusId: campus.id, classArmId, subjectId, name, topic: topic || null, createdBy: identity.profile.id }).returning({ id: cbtQuestionBanks.id, name: cbtQuestionBanks.name });
      await db.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: campus.id, action: "cbt_question_bank_created", entityType: "cbt_question_bank", entityId: bank.id, metadata: { name, classArmId, subjectId } });
      return NextResponse.json({ ok: true, bank }, { status: 201 });
    }

    if (action === "bulk_questions") {
      const bankId = text(body.bankId, 50);
      const input = body.questions;
      if (!validUuid(bankId) || !Array.isArray(input) || input.length < 1 || input.length > 500) return NextResponse.json({ error: "Choose a question bank and provide between 1 and 500 questions per import." }, { status: 422 });
      const [bank] = await db.select({ id: cbtQuestionBanks.id, classArmId: cbtQuestionBanks.classArmId, subjectId: cbtQuestionBanks.subjectId, campusId: cbtQuestionBanks.campusId }).from(cbtQuestionBanks).where(and(eq(cbtQuestionBanks.id, bankId), eq(cbtQuestionBanks.campusId, campus.id))).limit(1);
      if (!bank || !bank.classArmId || !await canUseClassSubject(identity, bank.classArmId, bank.subjectId)) return NextResponse.json({ error: "That bank is outside your assigned campus/class/subject." }, { status: 403 });
      const normalized = input.map((question, index) => normalizeQuestion(question as Record<string, unknown>, index));
      const existingRows = await db.select({ prompt: cbtQuestions.prompt }).from(cbtQuestions).where(eq(cbtQuestions.bankId, bankId));
      const existingPrompts = new Set(existingRows.map((row) => row.prompt.trim().toLowerCase()));
      const fresh = normalized.filter((question) => { const key = question.prompt.toLowerCase(); if (existingPrompts.has(key)) return false; existingPrompts.add(key); return true; });
      const skipped = normalized.length - fresh.length;
      if (!fresh.length) return NextResponse.json({ ok: true, imported: 0, skipped, message: "All rows were already present in this question bank." });
      const imported = await db.transaction(async (tx) => {
        const questionRows = await tx.insert(cbtQuestions).values(fresh.map((question) => ({ bankId, type: question.type, prompt: question.prompt, topic: question.topic || null, imageUrl: question.imageUrl, options: question.options, marks: question.marks, active: true }))).returning({ id: cbtQuestions.id });
        await tx.insert(cbtQuestionKeys).values(questionRows.map((question, index) => ({ questionId: question.id, answerKey: fresh[index].answerKey, explanation: fresh[index].explanation || null })));
        await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: campus.id, action: "cbt_questions_bulk_imported", entityType: "cbt_question_bank", entityId: bankId, metadata: { imported: questionRows.length, skipped, batchSize: normalized.length } });
        return questionRows.length;
      });
      return NextResponse.json({ ok: true, imported, skipped }, { status: 201 });
    }

    if (action === "create_exam") {
      const bankId = text(body.bankId, 50);
      const classArmId = text(body.classArmId, 50);
      const title = text(body.title, 180);
      const instructions = text(body.instructions, 4000);
      const durationMinutes = Number(body.durationMinutes);
      let examCode = text(body.examCode, 32).toUpperCase();
      if (!validUuid(bankId) || !validUuid(classArmId) || title.length < 2 || !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 300) return NextResponse.json({ error: "Choose a bank and class arm, enter a title, and set a duration from 1 to 300 minutes." }, { status: 422 });
      const [bank] = await db.select({ id: cbtQuestionBanks.id, classArmId: cbtQuestionBanks.classArmId, subjectId: cbtQuestionBanks.subjectId }).from(cbtQuestionBanks).where(and(eq(cbtQuestionBanks.id, bankId), eq(cbtQuestionBanks.campusId, campus.id))).limit(1);
      if (!bank || bank.classArmId !== classArmId || !await canUseClassSubject(identity, classArmId, bank.subjectId)) return NextResponse.json({ error: "The selected bank must match the class arm and your teaching assignment." }, { status: 403 });
      if (examCode && !/^[A-Z0-9-]{4,32}$/.test(examCode)) return NextResponse.json({ error: "Exam code must be 4–32 letters, digits or hyphens." }, { status: 422 });
      if (!examCode) examCode = `PR-${randomBytes(4).toString("hex").toUpperCase()}`;
      const questions = await db.select({ id: cbtQuestions.id, type: cbtQuestions.type, marks: cbtQuestions.marks, answerKey: cbtQuestionKeys.answerKey }).from(cbtQuestions).leftJoin(cbtQuestionKeys, eq(cbtQuestionKeys.questionId, cbtQuestions.id)).where(and(eq(cbtQuestions.bankId, bankId), eq(cbtQuestions.active, true))).orderBy(asc(cbtQuestions.createdAt));
      if (!questions.length || questions.length > 500) return NextResponse.json({ error: "The selected bank must contain 1–500 active questions." }, { status: 422 });
      if (questions.some((question) => question.type !== "theory" && !question.answerKey)) return NextResponse.json({ error: "Every objective question needs a correct answer before an exam can be assigned." }, { status: 422 });
      const dateValue = (value: unknown) => { if (value === "" || value === null || value === undefined) return null; if (typeof value !== "string" || Number.isNaN(Date.parse(value))) throw new Error("Enter valid exam schedule dates."); return new Date(value); };
      const opensAt = dateValue(body.opensAt);
      const closesAt = dateValue(body.closesAt);
      const revealAnswersAt = dateValue(body.revealAnswersAt);
      if (opensAt && closesAt && closesAt <= opensAt) return NextResponse.json({ error: "Exam close time must be later than the open time." }, { status: 422 });
      const exam = await db.transaction(async (tx) => {
        const [created] = await tx.insert(cbtExaminations).values({ campusId: campus.id, bankId, classArmId, title, examCode, instructions, durationMinutes, opensAt, closesAt, revealAnswersAt, allowResume: body.allowResume === true, showScoreImmediately: body.showScoreImmediately !== false, randomizeQuestions: body.randomizeQuestions === true, randomizeOptions: body.randomizeOptions === true, createdBy: identity.profile.id, published: false }).returning({ id: cbtExaminations.id, examCode: cbtExaminations.examCode, title: cbtExaminations.title });
        await tx.insert(cbtExamQuestions).values(questions.map((question, position) => ({ examinationId: created.id, questionId: question.id, position, marks: question.marks })));
        await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: campus.id, action: "cbt_exam_created", entityType: "cbt_examination", entityId: created.id, metadata: { examCode, bankId, classArmId, questionCount: questions.length } });
        return { ...created, questionCount: questions.length };
      });
      return NextResponse.json({ ok: true, exam }, { status: 201 });
    }

    if (action === "publish_exam") {
      const examinationId = text(body.examinationId, 50);
      const published = body.published === true;
      if (!validUuid(examinationId)) return NextResponse.json({ error: "Choose a valid exam." }, { status: 422 });
      const [exam] = await db.select({ id: cbtExaminations.id, title: cbtExaminations.title, examCode: cbtExaminations.examCode, classArmId: cbtExaminations.classArmId, bankSubjectId: cbtQuestionBanks.subjectId }).from(cbtExaminations).innerJoin(cbtQuestionBanks, eq(cbtExaminations.bankId, cbtQuestionBanks.id)).where(and(eq(cbtExaminations.id, examinationId), eq(cbtExaminations.campusId, campus.id))).limit(1);
       if (!exam || !await canUseClassSubject(identity, exam.classArmId, exam.bankSubjectId)) return NextResponse.json({ error: "This exam is outside your campus assignment." }, { status: 403 });
       const finalExamCode = exam.examCode || `PR-${randomBytes(4).toString("hex").toUpperCase()}`;
       if (published) {
        const keys = await db.select({ type: cbtQuestions.type, answerKey: cbtQuestionKeys.answerKey }).from(cbtExamQuestions).innerJoin(cbtQuestions, eq(cbtExamQuestions.questionId, cbtQuestions.id)).leftJoin(cbtQuestionKeys, eq(cbtQuestions.id, cbtQuestionKeys.questionId)).where(eq(cbtExamQuestions.examinationId, examinationId));
        if (!keys.length || keys.some((question) => question.type !== "theory" && !question.answerKey)) return NextResponse.json({ error: "Add correct answers for every objective question before publishing." }, { status: 422 });
      }
      await db.transaction(async (tx) => {
        await tx.update(cbtExaminations).set({ published, examCode: finalExamCode }).where(eq(cbtExaminations.id, examinationId));
        await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: campus.id, action: published ? "cbt_exam_published" : "cbt_exam_unpublished", entityType: "cbt_examination", entityId: examinationId, metadata: { examCode: finalExamCode } });
      });
      return NextResponse.json({ ok: true, published, examCode: finalExamCode });
    }

    return NextResponse.json({ error: "Choose a supported CBT action." }, { status: 400 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") return NextResponse.json({ error: "That exam code or question already exists." }, { status: 409 });
    if (error instanceof Error && error.message.includes("schedule dates")) return NextResponse.json({ error: error.message }, { status: 422 });
    console.error("CBT authoring action failed", error);
    return NextResponse.json({ error: "The CBT change could not be saved." }, { status: 503 });
  }
}
