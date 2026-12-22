import { and, asc, between, eq, inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { academicSessions, academicTerms, attendanceRecords, auditLogs, classArms, classTeachers, schoolClasses, staff, students } from "@/db/schema";
import { isUuid, text } from "@/lib/admin-guard";
import { ATTENDANCE_STATUSES, isDate, schoolToday, totals } from "@/lib/attendance";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";
const fail = (error: string, status = 422) => NextResponse.json({ error }, { status });

/** Class teachers mark their own class. Administrators can mark any class. */
async function context(request: NextRequest) {
  const me = await getPortalIdentity({ campusSlug: request.nextUrl.searchParams.get("campus") ?? "" });
  if (!me?.campus || me.profile.forcePasswordChange || !["super_admin", "head_of_campus", "campus_admin", "teacher"].includes(me.role)) return null;
  const campusId = me.campus.id;
  let classes = await db.select({ id: classArms.id, className: schoolClasses.name, armName: classArms.name }).from(classArms)
    .innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
    .where(and(eq(schoolClasses.campusId, campusId), eq(schoolClasses.active, true), eq(classArms.active, true)))
    .orderBy(asc(schoolClasses.sortOrder), asc(schoolClasses.name), asc(classArms.name));
  if (me.role === "teacher") {
    const own = await db.select({ classArmId: classTeachers.classArmId }).from(classTeachers).innerJoin(staff, eq(classTeachers.staffId, staff.id))
      .where(and(eq(staff.profileId, me.profile.id), eq(staff.campusId, campusId), eq(staff.active, true)));
    classes = classes.filter((c) => own.some((o) => o.classArmId === c.id));
  }
  return { me, campusId, classes };
}

const roster = (campusId: string, classArmId: string) => db.select({ id: students.id, admissionNumber: students.admissionNumber, firstName: students.firstName, lastName: students.lastName })
  .from(students).where(and(eq(students.campusId, campusId), eq(students.classArmId, classArmId), eq(students.status, "active"))).orderBy(asc(students.lastName), asc(students.firstName));

export async function GET(request: NextRequest) {
  const c = await context(request);
  if (!c) return fail("Sign in with a staff account.", 403);
  const q = request.nextUrl.searchParams;
  const classArmId = q.get("classArmId") ?? "";
  const date = isDate(q.get("date")) ? q.get("date")! : schoolToday();
  if (classArmId && !c.classes.some((k) => k.id === classArmId)) return fail("Only the class teacher or an administrator can open this register.", 403);
  const terms = await db.select({ id: academicTerms.id, name: academicTerms.name, session: academicSessions.name, startsOn: academicTerms.startsOn, endsOn: academicTerms.endsOn })
    .from(academicTerms).innerJoin(academicSessions, eq(academicTerms.sessionId, academicSessions.id)).where(eq(academicSessions.campusId, c.campusId)).orderBy(asc(academicSessions.name), asc(academicTerms.startsOn));
  const term = terms.find((t) => t.id === q.get("termId"));
  const pupils = classArmId ? await roster(c.campusId, classArmId) : [];
  const ids = pupils.map((p) => p.id);
  const marks = ids.length ? await db.select({ studentId: attendanceRecords.studentId, status: attendanceRecords.status, note: attendanceRecords.note })
    .from(attendanceRecords).where(and(inArray(attendanceRecords.studentId, ids), eq(attendanceRecords.attendanceDate, date))) : [];
  const history = ids.length && term ? await db.select({ studentId: attendanceRecords.studentId, status: attendanceRecords.status })
    .from(attendanceRecords).where(and(inArray(attendanceRecords.studentId, ids), between(attendanceRecords.attendanceDate, term.startsOn, term.endsOn))) : [];
  return NextResponse.json({
    today: schoolToday(), date, terms, marks,
    classes: c.classes.map((k) => ({ id: k.id, label: `${k.className} ${k.armName}` })),
    pupils: pupils.map((p) => ({ ...p, totals: totals(history.filter((h) => h.studentId === p.id)) })),
  });
}

export async function POST(request: NextRequest) {
  const c = await context(request);
  if (!c) return fail("Sign in with a staff account.", 403);
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const klass = c.classes.find((k) => k.id === body.classArmId);
  if (!klass) return fail("Only the class teacher or an administrator can mark this register.", 403);
  const date = body.date;
  if (!isDate(date) || date > schoolToday()) return fail("Choose today or an earlier date.");
  const given = Array.isArray(body.marks) ? body.marks as Record<string, unknown>[] : [];
  const ids = new Set((await roster(c.campusId, klass.id)).map((p) => p.id));
  if (!given.length || given.length > ids.size) return fail("There is nothing to save.");
  if (given.some((m) => !isUuid(m?.studentId) || !ids.has(m.studentId) || (m.status !== "" && !ATTENDANCE_STATUSES.includes(m.status as never)))) return fail("A mark is for a pupil outside this class. Nothing was saved.");
  await db.transaction(async (tx) => {
    for (const m of given) {
      const studentId = m.studentId as string;
      // An empty mark removes what was recorded by mistake.
      if (!m.status) await tx.delete(attendanceRecords).where(and(eq(attendanceRecords.studentId, studentId), eq(attendanceRecords.attendanceDate, date)));
      else {
        const set = { status: m.status as (typeof ATTENDANCE_STATUSES)[number], note: text(m.note, 240) || null, classArmId: klass.id, recordedBy: c.me.profile.id };
        await tx.insert(attendanceRecords).values({ campusId: c.campusId, studentId, attendanceDate: date, ...set })
          .onConflictDoUpdate({ target: [attendanceRecords.studentId, attendanceRecords.attendanceDate], set });
      }
    }
    await tx.insert(auditLogs).values({ actorProfileId: c.me.profile.id, campusId: c.campusId, action: "attendance_saved", entityType: "class_arm", entityId: klass.id, metadata: { date, count: given.length } });
  });
  return NextResponse.json({ ok: true });
}
