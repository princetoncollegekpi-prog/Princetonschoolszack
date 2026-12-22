import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { auditLogs, students, studentSubjectExclusions as excluded, subjects } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";
const fail = (error: string, status = 422) => NextResponse.json({ error }, { status });

async function manager(request: NextRequest) {
  const me = await getPortalIdentity({ campusSlug: request.nextUrl.searchParams.get("campus") ?? "" });
  if (!me?.campus || me.profile.forcePasswordChange || !["super_admin", "head_of_campus", "campus_admin"].includes(me.role)) return null;
  return { actorProfileId: me.profile.id, campusId: me.campus.id };
}
const offered = (campusId: string) => and(or(isNull(subjects.campusId), eq(subjects.campusId, campusId)), eq(subjects.active, true));

export async function GET(request: NextRequest) {
  const me = await manager(request);
  if (!me) return fail("Your role cannot manage subject choices.", 403);
  const [list, exclusions] = await Promise.all([
    db.select({ id: subjects.id, name: subjects.name, code: subjects.code }).from(subjects).where(offered(me.campusId)).orderBy(asc(subjects.name)),
    db.select({ studentId: excluded.studentId, subjectId: excluded.subjectId }).from(excluded).innerJoin(students, eq(excluded.studentId, students.id)).where(eq(students.campusId, me.campusId)),
  ]);
  return NextResponse.json({ subjects: list, exclusions });
}

export async function POST(request: NextRequest) {
  const me = await manager(request);
  if (!me) return fail("Your role cannot manage subject choices.", 403);
  const body = await request.json().catch(() => null) as { ids?: unknown; subjectId?: unknown; takes?: unknown } | null;
  const uuid = /^[0-9a-f-]{36}$/i;
  const ids = Array.isArray(body?.ids) ? [...new Set(body.ids.map(String))] : [];
  const subjectId = String(body?.subjectId ?? ""), takes = body?.takes;
  if (!ids.length || ids.length > 5000 || !ids.every((id) => uuid.test(id)) || !uuid.test(subjectId) || typeof takes !== "boolean") return fail("Select pupils and a subject.");
  const [subject] = await db.select({ id: subjects.id }).from(subjects).where(and(eq(subjects.id, subjectId), offered(me.campusId))).limit(1);
  const pupils = await db.select({ id: students.id }).from(students).where(and(inArray(students.id, ids), eq(students.campusId, me.campusId)));
  if (!subject || pupils.length !== ids.length) return fail("Some records are not in this campus. Reload and try again.", 404);
  await db.transaction(async (tx) => {
    if (takes) await tx.delete(excluded).where(and(eq(excluded.subjectId, subjectId), inArray(excluded.studentId, ids)));
    else await tx.insert(excluded).values(ids.map((studentId) => ({ studentId, subjectId }))).onConflictDoNothing();
    await tx.insert(auditLogs).values({ ...me, action: "student_subjects_changed", entityType: "subject", entityId: subjectId, metadata: { studentIds: ids, takes } });
  });
  return NextResponse.json({ ok: true });
}
