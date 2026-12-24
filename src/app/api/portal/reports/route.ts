import { and, asc, eq, inArray, desc, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { academicSessions, academicTerms, assessments, auditLogs, classArms, classSubjects, classTeachers, classTeacherHistory, componentScores, reportCards, reportSettings, reportTypes, schoolClasses, staff, students, subjects } from "@/db/schema";
import { isUuid, text } from "@/lib/admin-guard";
import { getPortalIdentity } from "@/lib/portal-auth";
import { getSiteContent } from "@/lib/site-content";
import { BEHAVIOURS, compute, rankAcross, DEFAULT_BANDS, type Band, DEFAULT_SETTINGS, headComment, isMockClass, isMockReport, STANDARD_ASSESSMENTS, STANDARD_REPORTS } from "@/lib/report";
import { sortAssessments } from "@/lib/sort-assessments";

export const dynamic = "force-dynamic";
const fail = (error: string, status = 422) => NextResponse.json({ error }, { status });
const open = (status: string) => status === "draft" || status === "rejected";

/** Class teachers see their own class only. Administrators see the whole campus. */
async function context(request: NextRequest) {
  const me = await getPortalIdentity({ campusSlug: request.nextUrl.searchParams.get("campus") ?? "" });
  if (!me?.campus || me.profile.forcePasswordChange || !["super_admin", "head_of_campus", "campus_admin", "teacher"].includes(me.role)) return null;
  const campus = me.campus;
  const manager = me.role !== "teacher";
  let classes = await db.select({ id: classArms.id, className: schoolClasses.name, armName: classArms.name }).from(classArms)
    .innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id)).where(eq(schoolClasses.campusId, campus.id)).orderBy(asc(schoolClasses.sortOrder), asc(schoolClasses.name), asc(classArms.name));
  if (!manager) {
    const own = await db.select({ classArmId: classTeachers.classArmId }).from(classTeachers).innerJoin(staff, eq(classTeachers.staffId, staff.id))
      .where(and(eq(staff.profileId, me.profile.id), eq(staff.campusId, campus.id), eq(staff.active, true)));
    classes = classes.filter((c) => own.some((o) => o.classArmId === c.id));
  }
  const terms = await db.select({ id: academicTerms.id, name: academicTerms.name, endsOn: academicTerms.endsOn, session: academicSessions.name }).from(academicTerms)
    .innerJoin(academicSessions, eq(academicTerms.sessionId, academicSessions.id)).where(eq(academicSessions.campusId, campus.id)).orderBy(asc(academicSessions.name), asc(academicTerms.startsOn));
  const types = await db.select().from(reportTypes).where(eq(reportTypes.campusId, campus.id)).orderBy(asc(reportTypes.name));
  // First, second then third term, with the report types in their usual order inside each.
  const order = (name: string) => { const i = STANDARD_REPORTS.findIndex((r) => r.name === name); return i < 0 ? STANDARD_REPORTS.length : i; };
  types.sort((a, b) => terms.findIndex((t) => t.id === a.termId) - terms.findIndex((t) => t.id === b.termId) || order(a.name) - order(b.name));
  const [saved] = await db.select().from(reportSettings).where(eq(reportSettings.campusId, campus.id));
  const list = sortAssessments(await db.select().from(assessments).where(eq(assessments.campusId, campus.id)).orderBy(asc(assessments.name)), (a) => a.name);
  // Falls back to the standard scale until the grading_scales migration has been run.
  const scale = await db.execute(sql`select bands from grading_scales where campus_id = ${campus.id}`).then((r) => (r.rows[0] as { bands: Band[] } | undefined)?.bands, () => undefined);
  const arms = await db.select({ id: classArms.id, className: schoolClasses.name, armName: classArms.name }).from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id)).where(eq(schoolClasses.campusId, campus.id));
  return { me, bands: scale ?? DEFAULT_BANDS, arms, campus, manager, classes, terms, types, list, settings: saved ?? { campusId: campus.id, ...DEFAULT_SETTINGS } };
}
type Context = NonNullable<Awaited<ReturnType<typeof context>>>;

async function calculate(c: Context, type: Context["types"][number], klass: Context["classes"][number]) {
  const roster = await db.select().from(students).where(and(eq(students.campusId, c.campus.id), eq(students.classArmId, klass.id), eq(students.status, "active"))).orderBy(asc(students.lastName), asc(students.firstName));
  const offered = await db.select({ id: subjects.id, name: subjects.name }).from(classSubjects).innerJoin(subjects, eq(classSubjects.subjectId, subjects.id))
    .where(and(eq(classSubjects.classArmId, klass.id), eq(classSubjects.active, true))).orderBy(asc(subjects.name));
  const ids = type.columns.flatMap((col) => col.assessmentIds);
  const scores = roster.length && ids.length ? await db.select().from(componentScores).where(and(inArray(componentScores.assessmentId, ids), inArray(componentScores.studentId, roster.map((p) => p.id)))) : [];
  const { results, notEntered } = compute({
    classArmId: klass.id, columns: sortAssessments(type.columns, (col) => col.label), bands: c.bands, pupils: roster, subjects: offered,
    assessments: c.list.map((a) => ({ ...a, maxScore: Number(a.maxScore) })),
    scores: scores.map((s) => ({ ...s, score: Number(s.score) })),
  });
  return { roster, results, notEntered };
}

async function build(c: Context, type: Context["types"][number], klass: Context["classes"][number]) {
  const { roster, results, notEntered } = await calculate(c, type, klass);
  const all = [...results.values()];
  for (const arm of c.arms.filter((a) => a.className === klass.className && a.id !== klass.id)) all.push(...(await calculate(c, type, arm)).results.values());
  const stored = await db.select().from(reportCards).where(and(eq(reportCards.reportTypeId, type.id), eq(reportCards.campusId, c.campus.id), eq(reportCards.classArmId, klass.id)));
  const term = c.terms.find((t) => t.id === type.termId)!;
  // The class teacher at the end of the report's term (today's, while the term is running or undated).
  const asAt = term.endsOn ? sql`(${term.endsOn}::date + 1)::timestamptz` : sql`now()`;
  const [teacher] = await db.select({ name: staff.fullName }).from(classTeacherHistory).innerJoin(staff, eq(classTeacherHistory.staffId, staff.id))
    .where(and(eq(classTeacherHistory.classArmId, klass.id), sql`${classTeacherHistory.fromAt} < ${asAt}`, sql`(${classTeacherHistory.toAt} is null or ${classTeacherHistory.toAt} >= ${asAt})`))
    .orderBy(desc(classTeacherHistory.fromAt)).limit(1);

  const live = roster.map((p) => ({
    studentId: p.id,
    data: {
      ...rankAcross(results.get(p.id)!, all),
      bands: c.bands,
      name: [p.firstName, p.middleName, p.lastName].filter(Boolean).join(" "), firstName: p.firstName, admissionNumber: p.admissionNumber, photo: p.photographUrl,
      className: `${klass.className} ${klass.armName}`, numberInClass: roster.length, classTeacher: teacher?.name ?? "",
      heading: type.heading || "School report sheet", title: `${term.name}${type.name === "End of term" ? "" : ` ${type.name}`} report card ${term.session}`,
      columns: sortAssessments(type.columns, (col) => col.label).map(({ label, max, counts }) => ({ label, max, counts })), resumes: type.resumesOn,
      school: c.campus.name, address: c.campus.address, motto: c.settings.motto,
      autoHead: results.get(p.id)!.rows.length ? headComment(results.get(p.id)!.average, p.firstName, c.settings) : "",
    },
  }));
  type Data = (typeof live)[number]["data"];
  const marks = (d: Data) => JSON.stringify([d.position, d.rows.map((r) => [r.subjectId, r.cols, r.total, r.position, r.classAvg])]);
  // Submitted and later cards keep the figures that were reviewed, even if the pupil has since left the class.
  const ids2 = [...new Set([...live.map((l) => l.studentId), ...stored.filter((s) => !open(s.approvalStatus)).map((s) => s.studentId)])];
  const cards = ids2.map((studentId) => {
    const now = live.find((l) => l.studentId === studentId)?.data;
    const card = stored.find((s) => s.studentId === studentId);
    const status = card?.approvalStatus ?? "draft";
    const data = card && !open(status) ? (card.snapshot as unknown as Data) : now!;
    return { studentId, status, data, stale: !open(status) && !!now && marks(now) !== marks(data), ratings: card?.ratings ?? {}, teacherComment: card?.teacherComment ?? "", headComment: card?.headComment ?? data.autoHead, headManual: card?.headComment != null };
  });
  return { cards, notEntered };
}

export async function GET(request: NextRequest) {
  const c = await context(request);
  if (!c) return fail("Sign in with a staff account.", 403);
  const q = request.nextUrl.searchParams;
  const type = c.types.find((t) => t.id === q.get("typeId"));
  const klass = c.classes.find((k) => k.id === q.get("classArmId"));
  if (q.get("classArmId") && !klass) return fail("Only the class teacher or an administrator can prepare this class.", 403);
  if (type && klass && isMockReport(type.name) && !isMockClass(klass.className)) return fail("Mock report cards are for Grade 9 and Grade 12 classes only.");
  const built = type && klass ? await build(c, type, klass) : { cards: [], notEntered: [] };
  return NextResponse.json({
    manager: c.manager, terms: c.terms, types: c.types, settings: c.settings,
    bands: c.bands, classes: c.classes.map((k) => ({ id: k.id, label: `${k.className} ${k.armName}` })),
    assessments: c.manager ? c.list.map((a) => ({ id: a.id, termId: a.termId, name: a.name, maxScore: Number(a.maxScore) })) : [],
    logoUrl: (await getSiteContent()).logoUrl,
    ...built,
  });
}

export async function POST(request: NextRequest) {
  const c = await context(request);
  if (!c) return fail("Sign in with a staff account.", 403);
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const action = text(body.action, 30);
  const campusId = c.campus.id;
  const log = (entityId: string, metadata: Record<string, unknown> = {}) => db.insert(auditLogs).values({ actorProfileId: c.me.profile.id, campusId, action, entityType: "report", entityId, metadata });
  const done = () => NextResponse.json({ ok: true });

  if (action === "save_grading") {
    if (!c.manager) return fail("Only administrators can change grading.", 403);
    const bands: Band[] = (Array.isArray(body.bands) ? body.bands as Band[] : []).slice(0, 20).map((b) => ({ min: Number(b?.min), letter: text(b?.letter, 5), remark: text(b?.remark, 40), point: b?.point === null || b?.point === undefined ? null : Number(b.point) }));
    const mins = bands.map((b) => b.min);
    if (!mins.includes(0) || new Set(mins).size !== mins.length || bands.some((b) => !b.letter || !(b.min >= 0 && b.min <= 100) || Number.isNaN(b.point))) return fail("Give each grade a letter and a different lowest mark from 0 to 100, with one grade starting at 0.");
    const json = JSON.stringify(bands);
    const saved = await db.execute(sql`insert into grading_scales (campus_id, bands) values (${campusId}, ${json}::jsonb) on conflict (campus_id) do update set bands = excluded.bands`).then(() => true, () => false);
    if (!saved) return fail("Run the grading_scales migration in Supabase first.", 500);
    await log(campusId, { bands });
    return done();
  }

  if (action === "create_standard") {
    if (!c.manager) return fail("Only administrators can set up report cards.", 403);
    const terms = c.terms.filter((t) => t.session === body.session);
    if (!terms.length) return fail("Choose a session.");
    const offered = await db.select({ classArmId: classSubjects.classArmId, subjectId: classSubjects.subjectId, className: schoolClasses.name }).from(classSubjects)
      .innerJoin(classArms, eq(classSubjects.classArmId, classArms.id)).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
      .where(and(eq(schoolClasses.campusId, campusId), eq(classSubjects.active, true), eq(classArms.active, true)));
    if (!offered.length) return fail("Add classes and give them subjects first.");
    const mock = offered.filter((o) => isMockClass(o.className));
    const unique = (list: string[]) => [...new Set(list)];
    let count = 0;
    await db.transaction(async (tx) => {
      for (const term of terms) {
        const ids = new Map<string, string>();
        for (const item of STANDARD_ASSESSMENTS) {
          const rows = item.mock ? mock : offered;
          if (!rows.length) continue;
          const found = c.list.find((a) => a.termId === term.id && a.name.toLowerCase() === item.name.toLowerCase());
          const classArmIds = unique([...(found?.classArmIds ?? []), ...rows.map((r) => r.classArmId)]);
          const subjectIds = unique([...(found?.subjectIds ?? []), ...rows.map((r) => r.subjectId)]);
          // Running this again adds new classes and subjects; existing maximums and scores are left alone.
          if (found) { await tx.update(assessments).set({ classArmIds, subjectIds }).where(eq(assessments.id, found.id)); ids.set(item.name, found.id); }
          else {
            const [made] = await tx.insert(assessments).values({ campusId, termId: term.id, name: item.name, maxScore: String(item.maxScore), classArmIds, subjectIds }).returning({ id: assessments.id });
            ids.set(item.name, made.id);
          }
        }
        for (const report of STANDARD_REPORTS) {
          if (c.types.some((t) => t.termId === term.id && t.name.toLowerCase() === report.name.toLowerCase())) continue;
          const columns = report.columns.map(({ label, max, from, counts, parts }) => ({ label, max, counts, parts: parts?.map(({ from, ...p }) => ({ ...p, assessmentIds: from.flatMap((name) => ids.get(name) ?? []) })), assessmentIds: from.flatMap((name) => ids.get(name) ?? []) }));
          if (columns.some((col) => !col.assessmentIds.length)) continue;
          await tx.insert(reportTypes).values({ campusId, termId: term.id, name: report.name, columns });
          count++;
        }
      }
    });
    await log(campusId, { session: body.session, created: count });
    return NextResponse.json({ ok: true, message: count ? `${count} report card types created for ${body.session}.` : "All standard report cards already exist. Classes and subjects were brought up to date." });
  }

  if (action === "save_settings" || action === "save_type" || action === "delete_type") {
    if (!c.manager) return fail("Only administrators can change report types and comments.", 403);
    if (action === "save_settings") {
      const values = { motto: text(body.motto, 120), headHigh: text(body.headHigh, 300), headMid: text(body.headMid, 300), headLow: text(body.headLow, 300) };
      if (!values.headHigh || !values.headMid || !values.headLow) return fail("Enter all three head comments.");
      await db.insert(reportSettings).values({ campusId, ...values }).onConflictDoUpdate({ target: reportSettings.campusId, set: values });
      await log(campusId, values);
      return done();
    }
    const current = c.types.find((t) => t.id === body.id);
    const used = current ? await db.select({ id: reportCards.id }).from(reportCards).where(eq(reportCards.reportTypeId, current.id)).limit(1) : [];
    if (action === "delete_type") {
      if (!current) return fail("Report type not found.", 404);
      if (used.length) return fail("Report cards already exist for this type, so it cannot be deleted.", 409);
      await db.delete(reportTypes).where(eq(reportTypes.id, current.id));
      await log(current.id, { name: current.name });
      return done();
    }
    const name = text(body.name, 60), termId = text(body.termId, 36);
    const columns = (Array.isArray(body.columns) ? body.columns : []).slice(0, 20).map((raw) => {
      const col = (raw ?? {}) as Record<string, unknown>;
      const ids = Array.isArray(col.assessmentIds) ? col.assessmentIds.filter(isUuid) : [];
      return { label: text(col.label, 40), max: Number(col.max), assessmentIds: ids, counts: col.counts !== false, method: (col.method === "average" || col.method === "best" ? col.method : "total") as "total" | "average" | "best", optional: col.optional === true, parts: Array.isArray(col.parts) && col.parts.length ? col.parts.slice(0, 8).map((p) => ({ label: text(p?.label, 40), marks: Number(p?.marks), onlyEntered: p?.onlyEntered === true, assessmentIds: ((Array.isArray(p?.assessmentIds) ? p.assessmentIds : []) as string[]).filter((id) => c.list.some((a) => a.id === id && a.termId === body.termId)) })) : undefined };
    });
    if (!name || !c.terms.some((t) => t.id === termId)) return fail("Enter a name and choose a term.");
    if (!columns.length || columns.some((col) => !col.label || !(col.max > 0) || !col.assessmentIds.length)) return fail("Every column needs a heading, its marks and at least one assessment.");
    if (columns.some((col) => col.parts && (col.parts.some((p) => !(p.marks > 0) || !p.assessmentIds.length) || Math.abs(col.parts.reduce((t, p) => t + p.marks, 0) - col.max) > 0.001))) return fail("Give every section its marks and at least one assessment.");
    if (!columns.some((col) => col.counts)) return fail("Tick at least one column to count towards the total.");
    const chosen = columns.flatMap((col) => col.assessmentIds);
    if (new Set(chosen).size !== chosen.length || chosen.some((id) => !c.list.some((a) => a.id === id && a.termId === termId))) return fail("Use each assessment once, from the chosen term.");
    if (c.types.some((t) => t.id !== current?.id && t.termId === termId && t.name.toLowerCase() === name.toLowerCase())) return fail("This term already has a report type with that name.", 409);
    if (current && used.length && current.termId !== termId) return fail("Report cards exist, so the term cannot change.", 409);
    const values = { campusId, termId, name, columns, heading: text(body.heading, 100), resumesOn: /^\d{4}-\d{2}-\d{2}$/.test(String(body.resumesOn)) ? String(body.resumesOn) : null };
    if (current) await db.update(reportTypes).set(values).where(eq(reportTypes.id, current.id));
    else await db.insert(reportTypes).values(values);
    await log(current?.id ?? name, values);
    return done();
  }

  const type = c.types.find((t) => t.id === body.typeId);
  const klass = c.classes.find((k) => k.id === body.classArmId);
  if (!type || !klass) return fail("That report or class is not available to you.", 403);
  if (isMockReport(type.name) && !isMockClass(klass.className)) return fail("Mock report cards are for Grade 9 and Grade 12 classes only.");
  const { cards } = await build(c, type, klass);
  const wanted = Array.isArray(body.studentIds) ? body.studentIds : [body.studentId];
  const chosen = cards.filter((card) => wanted.includes(card.studentId));
  if (!chosen.length) return fail("Choose a pupil in this class.");
  const base = (studentId: string) => ({ campusId, studentId, termId: type.termId, reportTypeId: type.id, classArmId: klass.id, generatedBy: c.me.profile.id });
  const target = [reportCards.studentId, reportCards.reportTypeId];

  if (action === "save_card") {
    const card = chosen[0];
    const set: Partial<typeof reportCards.$inferInsert> = {};
    if (body.ratings !== undefined || body.teacherComment !== undefined) {
      if (!open(card.status)) return fail("This card has been submitted. It must be returned before it can change.", 409);
      const given = (body.ratings ?? {}) as Record<string, unknown>;
      set.ratings = Object.fromEntries(BEHAVIOURS.filter((b) => [1, 2, 3, 4, 5].includes(Number(given[b]))).map((b) => [b, Number(given[b])]));
      set.teacherComment = text(body.teacherComment, 600);
      set.classArmId = klass.id;
    }
    if (body.headComment !== undefined) {
      if (!c.manager) return fail("Only the head or an administrator can write this comment.", 403);
      if (card.status === "published") return fail("Return the published card before changing it.", 409);
      // Empty means "go back to the automatic comment".
      set.headComment = text(body.headComment, 600) || null;
    }
    if (!Object.keys(set).length) return fail("There is nothing to save.");
    await db.insert(reportCards).values({ ...base(card.studentId), ...set }).onConflictDoUpdate({ target, set });
    await log(card.studentId, set);
    return done();
  }

  const moves = { submit: ["submitted", ["draft", "rejected"]], approve: ["approved", ["submitted"]], publish: ["published", ["approved"]], return: ["rejected", ["submitted", "approved", "published"]] } as const;
  const move = moves[action as keyof typeof moves];
  if (!move) return fail("Unsupported action.", 400);
  if (action !== "submit" && !c.manager) return fail("Only the head or an administrator can do that.", 403);
  const [status, from] = move;
  const eligible = chosen.filter((card) => (from as readonly string[]).includes(card.status) && (action !== "submit" || card.data.rows.length));
  if (!eligible.length) return fail("None of the chosen cards is ready for that step.", 409);
  await db.transaction(async (tx) => {
    for (const card of eligible) {
      const set = { approvalStatus: status, publishedAt: status === "published" ? new Date() : null, ...(action === "submit" ? { snapshot: card.data as unknown as Record<string, unknown>, classArmId: klass.id } : {}) };
      await tx.insert(reportCards).values({ ...base(card.studentId), ...set }).onConflictDoUpdate({ target, set });
    }
  });
  await log(type.id, { classArmId: klass.id, students: eligible.map((e) => e.studentId) });
  return NextResponse.json({ ok: true, count: eligible.length });
}
