import { createCipheriv, createHash, randomBytes, createHmac, randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { cbtExamQuestions, cbtExaminations, cbtQuestionBanks, cbtQuestionKeys, cbtQuestions, classArms, schoolClasses, students, subjects } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const campusSlug = request.nextUrl.searchParams.get("campus") ?? "";
  const identity = await getPortalIdentity({ campusSlug });
  if (!identity || identity.profile.forcePasswordChange) return NextResponse.json({ error: "Sign in with an authorised campus administrator account." }, { status: 401 });
  if (!identity.campus || (identity.role !== "super_admin" && identity.role !== "head_of_campus" && identity.role !== "campus_admin")) return NextResponse.json({ error: "Only a campus administrator can prepare a LAN CBT bundle." }, { status: 403 });
  const secret = process.env.LAN_SYNC_SECRET;
  if (!secret || secret.length < 32) return NextResponse.json({ error: "LAN_SYNC_SECRET must be configured as a high-entropy secret before packages can be signed." }, { status: 503 });

  try {
    const [studentRows, examRows] = await Promise.all([
      db.select({ id: students.id, admissionNumber: students.admissionNumber, username: students.username, passwordSalt: students.passwordSalt, passwordHash: students.passwordHash, firstName: students.firstName, middleName: students.middleName, lastName: students.lastName, classArmId: students.classArmId, className: schoolClasses.name, armName: classArms.name })
        .from(students)
        .leftJoin(classArms, eq(students.classArmId, classArms.id))
        .leftJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
        .where(and(eq(students.campusId, identity.campus.id), eq(students.status, "active")))
        .orderBy(asc(students.admissionNumber)),
      db.select({ id: cbtExaminations.id, bankId: cbtExaminations.bankId, classArmId: cbtExaminations.classArmId, className: schoolClasses.name, armName: classArms.name, title: cbtExaminations.title, examCode: cbtExaminations.examCode, instructions: cbtExaminations.instructions, durationMinutes: cbtExaminations.durationMinutes, opensAt: cbtExaminations.opensAt, closesAt: cbtExaminations.closesAt, answerReleaseAt: cbtExaminations.revealAnswersAt, allowResume: cbtExaminations.allowResume, showScoreImmediately: cbtExaminations.showScoreImmediately, randomizeQuestions: cbtExaminations.randomizeQuestions, randomizeOptions: cbtExaminations.randomizeOptions, subject: subjects.name })
        .from(cbtExaminations)
        .innerJoin(cbtQuestionBanks, eq(cbtExaminations.bankId, cbtQuestionBanks.id))
        .innerJoin(subjects, eq(cbtQuestionBanks.subjectId, subjects.id))
        .innerJoin(classArms, eq(cbtExaminations.classArmId, classArms.id))
        .innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
        .where(and(eq(cbtExaminations.campusId, identity.campus.id), eq(schoolClasses.campusId, identity.campus.id), eq(cbtQuestionBanks.campusId, identity.campus.id), eq(cbtExaminations.published, true)))
        .orderBy(asc(cbtExaminations.title)),
    ]);

    const exams = [];
    for (const exam of examRows) {
      if (!exam.examCode) return NextResponse.json({ error: `Exam “${exam.title}” needs a unique exam code. Publish or re-publish it from the CBT dashboard first.` }, { status: 422 });
      const questions = await db.select({ id: cbtQuestions.id, type: cbtQuestions.type, prompt: cbtQuestions.prompt, topic: cbtQuestions.topic, imageUrl: cbtQuestions.imageUrl, options: cbtQuestions.options, marks: cbtExamQuestions.marks, answerKey: cbtQuestionKeys.answerKey, explanation: cbtQuestionKeys.explanation, position: cbtExamQuestions.position })
        .from(cbtExamQuestions)
        .innerJoin(cbtQuestions, eq(cbtExamQuestions.questionId, cbtQuestions.id))
        .leftJoin(cbtQuestionKeys, eq(cbtQuestionKeys.questionId, cbtQuestions.id))
        .where(eq(cbtExamQuestions.examinationId, exam.id))
        .orderBy(asc(cbtExamQuestions.position));
      if (!questions.length) continue;
      const missingKey = questions.find((question) => question.type !== "theory" && !question.answerKey);
      if (missingKey) return NextResponse.json({ error: `Exam “${exam.title}” cannot be synchronized: an objective question has no answer key.` }, { status: 422 });
      exams.push({
        id: exam.id,
        title: exam.title,
        examCode: exam.examCode,
        subject: exam.subject,
        classArmId: exam.classArmId,
        className: `${exam.className} ${exam.armName}`,
        instructions: exam.instructions,
        durationMinutes: exam.durationMinutes,
        opensAt: exam.opensAt?.toISOString() ?? null,
        closesAt: exam.closesAt?.toISOString() ?? null,
        answerReleaseAt: exam.answerReleaseAt?.toISOString() ?? null,
        allowResume: exam.allowResume,
        showScoreImmediately: exam.showScoreImmediately,
        randomizeQuestions: exam.randomizeQuestions,
        randomizeOptions: exam.randomizeOptions,
        published: true,
        questions: questions.map((question) => ({
          id: question.id,
          type: question.type,
          prompt: question.prompt,
          topic: question.topic,
          // External URLs cannot be relied on during a disconnected LAN exam. Image sync is a later phase.
          imageUrl: question.imageUrl?.startsWith("data:image/") ? question.imageUrl : "",
          options: Array.isArray(question.options) ? question.options.map((option) => ({ id: option.id, text: option.text, imageData: option.imageUrl?.startsWith("data:image/") ? option.imageUrl : "" })) : [],
          marks: Number(question.marks || 1),
          answerKey: question.answerKey,
          explanation: question.explanation,
        })),
      });
    }

    const payload = {
      format: "princeton-lan-cbt-sync",
      version: 1,
      bundleId: randomUUID(),
      createdAt: new Date().toISOString(),
      campus: { id: identity.campus.id, slug: identity.campus.slug, name: identity.campus.name },
      students: studentRows.map((student) => ({ id: student.id, admissionNumber: student.admissionNumber, username: student.username, passwordSalt: student.passwordSalt, passwordHash: student.passwordHash, fullName: [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" "), classArmId: student.classArmId, className: [student.className, student.armName].filter(Boolean).join(" "), active: true })),
      exams,
    };
    const signature = createHmac("sha256", secret).update(JSON.stringify(payload)).digest("hex");
    // Encrypted so a copied file does not reveal answer keys or pupil login data.
    const key = createHash("sha256").update(`lan-bundle:${secret}`).digest();
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const data = Buffer.concat([cipher.update(JSON.stringify({ payload, signature }), "utf8"), cipher.final()]);
    const body = JSON.stringify({ format: "princeton-lan-cbt-encrypted-bundle", version: 1, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") });
    const slugForFile = identity.campus.slug.replace(/[^a-z0-9-]/g, "-");
    return new NextResponse(body, { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="princeton-lan-${slugForFile}-${new Date().toISOString().slice(0, 10)}.json"`, "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("LAN CBT package could not be generated", error);
    return NextResponse.json({ error: "The signed LAN package could not be generated." }, { status: 503 });
  }
}
