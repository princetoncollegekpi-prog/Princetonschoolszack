import { and, asc, eq, inArray, max } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { academicSessions, academicTerms, assessmentScores, assessments, auditLogs, classArms, classSubjects, componentScores, feeInvoices, reportCards, reportTypes, schoolClasses, staff, students, studentSubjectExclusions, subjects, teacherAssignments } from "@/db/schema";
import { isUuid, text } from "@/lib/admin-guard";
import { getPortalIdentity } from "@/lib/portal-auth";
import { sortAssessments } from "@/lib/sort-assessments";

export const dynamic = "force-dynamic";
const fail = (error: string, status = 422) => NextResponse.json({ error }, { status });

async function context(request: NextRequest) {
  const me = await getPortalIdentity({ campusSlug: request.nextUrl.searchParams.get("campus") ?? "" });
  if (!me?.campus || me.profile.forcePasswordChange || !["super_admin", "head_of_campus", "campus_admin", "teacher"].includes(me.role)) return null;
  const campusId = me.campus.id;
  const manager = me.role !== "teacher";
  let pairs = await db.select({ classArmId: classSubjects.classArmId, subjectId: classSubjects.subjectId, className: schoolClasses.name, armName: classArms.name, subjectName: subjects.name })
    .from(classSubjects).innerJoin(classArms, eq(classSubjects.classArmId, classArms.id)).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id)).innerJoin(subjects, eq(classSubjects.subjectId, subjects.id))
    .where(and(eq(schoolClasses.campusId, campusId), eq(classSubjects.active, true))).orderBy(asc(schoolClasses.sortOrder), asc(schoolClasses.name), asc(classArms.name), asc(subjects.name));
  if (!manager) {
    const own = await db.select({ classArmId: teacherAssignments.classArmId, subjectId: teacherAssignments.subjectId }).from(teacherAssignments).innerJoin(staff, eq(teacherAssignments.staffId, staff.id))
      .where(and(eq(staff.profileId, me.profile.id), eq(staff.campusId, campusId), eq(staff.active, true), eq(teacherAssignments.active, true)));
    pairs = pairs.filter((p) => own.some((o) => o.classArmId === p.classArmId && o.subjectId === p.subjectId));
  }
  const terms = await db.select({ id: academicTerms.id, name: academicTerms.name, session: academicSessions.name, sessionId: academicSessions.id, startsOn: academicTerms.startsOn, endsOn: academicTerms.endsOn, sessionStartsOn: academicSessions.startsOn, sessionEndsOn: academicSessions.endsOn })
    .from(academicTerms).innerJoin(academicSessions, eq(academicTerms.sessionId, academicSessions.id)).where(eq(academicSessions.campusId, campusId)).orderBy(asc(academicSessions.name), asc(academicTerms.startsOn));
  const list = sortAssessments(await db.select().from(assessments).where(eq(assessments.campusId, campusId)).orderBy(asc(assessments.name)), (a) => a.name);
  return { me, campusId, manager, pairs, terms, list };
}

export async function GET(request: NextRequest) {
  const c = await context(request);
  if (!c) return fail("Sign in with a staff account.", 403);
  const q = request.nextUrl.searchParams;
  const classArmId = q.get("classArmId"), subjectId = q.get("subjectId");
  let pupils: unknown[] = [], scores: unknown[] = [];
  if (classArmId && subjectId) {
    if (!c.pairs.some((p) => p.classArmId === classArmId && p.subjectId === subjectId)) return fail("That class and subject are not assigned to you.", 403);
    pupils = await db.select({ id: students.id, admissionNumber: students.admissionNumber, firstName: students.firstName, middleName: students.middleName, lastName: students.lastName })
      .from(students).where(and(eq(students.campusId, c.campusId), eq(students.classArmId, classArmId), eq(students.status, "active"))).orderBy(asc(students.lastName), asc(students.firstName));
    scores = await db.select({ assessmentId: componentScores.assessmentId, studentId: componentScores.studentId, score: componentScores.score }).from(componentScores)
      .where(and(eq(componentScores.classArmId, classArmId), eq(componentScores.subjectId, subjectId)));
    // Leave out pupils who don't take this subject, but never hide one who already has a score.
    const out = new Set((await db.select({ id: studentSubjectExclusions.studentId }).from(studentSubjectExclusions).where(eq(studentSubjectExclusions.subjectId, subjectId))).map((row) => row.id));
    for (const row of scores as { studentId: string }[]) out.delete(row.studentId);
    pupils = (pupils as { id: string }[]).filter((pupil) => !out.has(pupil.id));
  }
  return NextResponse.json({ manager: c.manager, pairs: c.pairs, terms: c.terms, assessments: c.list, pupils, scores });
}

export async function POST(request: NextRequest) {
  const c = await context(request);
  if (!c) return fail("Sign in with a staff account.", 403);
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const action = text(body.action, 30);
  const log = (entityId: string, metadata: Record<string, unknown> = {}) => db.insert(auditLogs).values({ actorProfileId: c.me.profile.id, campusId: c.campusId, action, entityType: "scores", entityId, metadata });

  if (action === "save_scores") {
    const { classArmId, subjectId } = body;
    if (!c.pairs.some((p) => p.classArmId === classArmId && p.subjectId === subjectId)) return fail("That class and subject are not assigned to you.", 403);
    const cells = (Array.isArray(body.cells) ? body.cells : []) as { studentId: string; assessmentId: string; score: string }[];
    if (!cells.length || cells.length > 3000) return fail("There is nothing to save, or too much at once.");
    const roster = await db.select({ id: students.id }).from(students).where(and(eq(students.campusId, c.campusId), eq(students.classArmId, classArmId as string), eq(students.status, "active")));
    for (const cell of cells) {
      const a = c.list.find((x) => x.id === cell.assessmentId && x.active && x.classArmIds.includes(classArmId as string) && x.subjectIds.includes(subjectId as string));
      if (!a || !roster.some((s) => s.id === cell.studentId)) return fail("A score is for a pupil or assessment outside this class. Nothing was saved.");
      const value = String(cell.score ?? "").trim();
      if (value && !(/^\d+(\.\d{1,2})?$/.test(value) && Number(value) <= Number(a.maxScore))) return fail(`${a.name}: "${value}" must be a number from 0 to ${Number(a.maxScore)}. Nothing was saved.`);
    }
    const previous = await db.select().from(componentScores).where(and(eq(componentScores.subjectId, subjectId as string), inArray(componentScores.studentId, cells.map((x) => x.studentId))));
    await db.transaction(async (tx) => {
      for (const cell of cells) {
        const key = and(eq(componentScores.assessmentId, cell.assessmentId), eq(componentScores.studentId, cell.studentId), eq(componentScores.subjectId, subjectId as string));
        const score = String(cell.score).trim();
        if (!score) await tx.delete(componentScores).where(key);
        else await tx.insert(componentScores).values({ assessmentId: cell.assessmentId, studentId: cell.studentId, subjectId: subjectId as string, classArmId: classArmId as string, score, enteredBy: c.me.profile.id })
          .onConflictDoUpdate({ target: [componentScores.assessmentId, componentScores.studentId, componentScores.subjectId], set: { score, classArmId: classArmId as string, enteredBy: c.me.profile.id, updatedAt: new Date() } });
      }
    });
    await log(subjectId as string, { classArmId, cells, previous: previous.map((p) => [p.assessmentId, p.studentId, p.score]), reason: text(body.reason, 200) });
    return NextResponse.json({ ok: true });
  }

  if (!c.manager) return fail("Only administrators can change sessions and assessments.", 403);

  if (action === "add_session") {
    const name = text(body.name, 30), startsOn = text(body.startsOn, 10), endsOn = text(body.endsOn, 10);
    if (!name || !startsOn || !(endsOn > startsOn)) return fail("Enter a session name and valid dates.");
    if (c.terms.some((t) => t.session === name)) return fail("That session already exists.", 409);
    await db.transaction(async (tx) => {
      const [session] = await tx.insert(academicSessions).values({ campusId: c.campusId, name, startsOn, endsOn }).returning({ id: academicSessions.id });
      await tx.insert(academicTerms).values(["First Term", "Second Term", "Third Term"].map((term) => ({ sessionId: session.id, name: term, startsOn, endsOn })));
    });
    await log(name);
    return NextResponse.json({ ok: true });
  }

  if (action === "edit_session" || action === "delete_session") {
    const terms = c.terms.filter((t) => t.sessionId === body.id);
    if (!terms.length) return fail("Session not found.", 404);
    const sessionId = terms[0].sessionId, ids = terms.map((t) => t.id);
    if (action === "delete_session") {
      const uses = await Promise.all([assessments, reportTypes, reportCards, assessmentScores, feeInvoices].map((table) => db.select({ termId: table.termId }).from(table).where(inArray(table.termId, ids)).limit(1)));
      if (uses.some((rows) => rows.length)) return fail("This session has assessments or records, so it cannot be deleted.", 409);
      await db.transaction(async (tx) => {
        await tx.delete(academicTerms).where(eq(academicTerms.sessionId, sessionId));
        await tx.delete(academicSessions).where(eq(academicSessions.id, sessionId));
      });
    } else {
      const name = text(body.name, 30), startsOn = text(body.startsOn, 10), endsOn = text(body.endsOn, 10);
      if (!name || !startsOn || !(endsOn > startsOn)) return fail("Enter a session name and valid dates.");
      if (c.terms.some((t) => t.sessionId !== sessionId && t.session === name)) return fail("That session already exists.", 409);
      // Terms still copying the old session dates follow the session; set terms must stay inside it.
      const unset = (t: (typeof terms)[number]) => t.startsOn === t.sessionStartsOn && t.endsOn === t.sessionEndsOn;
      if (terms.some((t) => !unset(t) && (t.startsOn < startsOn || t.endsOn > endsOn))) return fail("A term falls outside those dates. Change the term dates first.");
      await db.transaction(async (tx) => {
        await tx.update(academicSessions).set({ name, startsOn, endsOn }).where(eq(academicSessions.id, sessionId));
        for (const t of terms.filter(unset)) await tx.update(academicTerms).set({ startsOn, endsOn }).where(eq(academicTerms.id, t.id));
      });
    }
    await log(sessionId);
    return NextResponse.json({ ok: true });
  }

  if (action === "edit_term") {
    const term = c.terms.find((t) => t.id === body.id);
    const startsOn = text(body.startsOn, 10), endsOn = text(body.endsOn, 10);
    if (!term) return fail("Term not found.", 404);
    if (!(endsOn > startsOn) || startsOn < term.sessionStartsOn || endsOn > term.sessionEndsOn) return fail("Term dates must be in order and inside the session.");
    await db.update(academicTerms).set({ startsOn, endsOn }).where(eq(academicTerms.id, term.id));
    await log(term.id, { startsOn, endsOn });
    return NextResponse.json({ ok: true });
  }

  const current = c.list.find((a) => a.id === body.id);
  const usedInReport = async () => !!current && (await db.select({ columns: reportTypes.columns }).from(reportTypes).where(eq(reportTypes.campusId, c.campusId))).some((t) => t.columns.some((col) => col.assessmentIds.includes(current.id)));
  if (action === "delete_assessment" || action === "toggle_assessment") {
    if (!current) return fail("Assessment not found.", 404);
    if (action === "toggle_assessment") await db.update(assessments).set({ active: !current.active }).where(eq(assessments.id, current.id));
    else {
      const used = await db.select({ id: componentScores.studentId }).from(componentScores).where(eq(componentScores.assessmentId, current.id)).limit(1);
      if (used.length) return fail("Scores exist for this assessment. Turn it off instead, so the records are kept.", 409);
      if (await usedInReport()) return fail("A report type uses this assessment. Remove it from the report type first.", 409);
      await db.delete(assessments).where(eq(assessments.id, current.id));
    }
    await log(current.id, { name: current.name });
    return NextResponse.json({ ok: true });
  }

  if (action !== "save_assessment") return fail("Unsupported action.", 400);
  const name = text(body.name, 80), maxScore = Number(body.maxScore), termId = text(body.termId, 36);
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter(isUuid) : []);
  const classArmIds = ids(body.classArmIds), subjectIds = ids(body.subjectIds);
  if (!name || !(maxScore > 0 && maxScore <= 1000) || !c.terms.some((t) => t.id === termId)) return fail("Enter a name, a term and a maximum score.");
  if (!classArmIds.length || !subjectIds.length || !classArmIds.every((id) => c.pairs.some((p) => p.classArmId === id)) || !subjectIds.every((id) => c.pairs.some((p) => p.subjectId === id))) return fail("Choose at least one class and one subject.");
  if (c.list.some((a) => a.id !== current?.id && a.termId === termId && a.name.toLowerCase() === name.toLowerCase())) return fail("This term already has an assessment with that name.", 409);
  const values = { campusId: c.campusId, termId, name, maxScore: String(maxScore), classArmIds, subjectIds };
  if (current) {
    const used = await db.select({ classArmId: componentScores.classArmId, subjectId: componentScores.subjectId, top: max(componentScores.score) }).from(componentScores).where(eq(componentScores.assessmentId, current.id)).groupBy(componentScores.classArmId, componentScores.subjectId);
    if (termId !== current.termId && await usedInReport()) return fail("A report type uses this assessment, so the term cannot change.", 409);
    if (used.length && termId !== current.termId) return fail("Scores exist, so the term cannot change.", 409);
    if (used.some((u) => Number(u.top) > maxScore || !classArmIds.includes(u.classArmId) || !subjectIds.includes(u.subjectId))) return fail("Scores already entered would fall outside that maximum, class or subject.", 409);
    await db.update(assessments).set(values).where(eq(assessments.id, current.id));
  } else await db.insert(assessments).values(values);
  await log(current?.id ?? name, values);
  return NextResponse.json({ ok: true });
}
