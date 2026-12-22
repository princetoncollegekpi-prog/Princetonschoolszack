import { and, asc, count, eq, inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { auditLogs, classArms, schoolClasses, students } from "@/db/schema";
import { isUuid } from "@/lib/admin-guard";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";
const fail = (error: string, status = 422) => NextResponse.json({ error }, { status });

async function context(request: NextRequest) {
  const me = await getPortalIdentity({ campusSlug: request.nextUrl.searchParams.get("campus") ?? "" });
  if (!me?.campus || me.profile.forcePasswordChange || !["super_admin", "head_of_campus", "campus_admin"].includes(me.role)) return null;
  const arms = await db.select({ id: classArms.id, className: schoolClasses.name, armName: classArms.name }).from(classArms)
    .innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
    .where(and(eq(schoolClasses.campusId, me.campus.id), eq(schoolClasses.active, true), eq(classArms.active, true)))
    .orderBy(asc(schoolClasses.sortOrder), asc(schoolClasses.name), asc(classArms.name));
  return { me, campusId: me.campus.id, arms };
}

export async function GET(request: NextRequest) {
  const c = await context(request);
  if (!c) return fail("Administrator access is required.", 403);
  const from = request.nextUrl.searchParams.get("from") ?? "";
  if (from && !c.arms.some((a) => a.id === from)) return fail("Class not found.", 404);
  const [counts, pupils] = await Promise.all([
    db.select({ classArmId: students.classArmId, total: count() }).from(students).where(and(eq(students.campusId, c.campusId), eq(students.status, "active"))).groupBy(students.classArmId),
    from ? db.select({ id: students.id, admissionNumber: students.admissionNumber, firstName: students.firstName, lastName: students.lastName }).from(students)
      .where(and(eq(students.campusId, c.campusId), eq(students.classArmId, from), eq(students.status, "active"))).orderBy(asc(students.lastName), asc(students.firstName)) : [],
  ]);
  return NextResponse.json({ pupils, arms: c.arms.map((a) => ({ id: a.id, label: `${a.className} ${a.armName}`, total: counts.find((x) => x.classArmId === a.id)?.total ?? 0 })) });
}

export async function POST(request: NextRequest) {
  const c = await context(request);
  if (!c) return fail("Administrator access is required.", 403);
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const from = c.arms.find((a) => a.id === body.from);
  const graduate = body.to === "graduated";
  const to = c.arms.find((a) => a.id === body.to);
  const ids = Array.isArray(body.studentIds) ? [...new Set(body.studentIds.filter(isUuid))] : [];
  if (!from || (!graduate && (!to || to.id === from.id))) return fail("Choose the class to move from and a different class to move to.");
  if (!ids.length) return fail("Tick at least one pupil.");
  if (to && body.allowOccupied !== true) {
    const [there] = await db.select({ total: count() }).from(students).where(and(eq(students.campusId, c.campusId), eq(students.classArmId, to.id), eq(students.status, "active")));
    if (there?.total) return NextResponse.json({ error: `${to.className} ${to.armName} already has ${there.total} pupils. Promote the highest class first, or confirm that you want to join the two groups.`, needsConfirm: true }, { status: 409 });
  }
  try {
    await db.transaction(async (tx) => {
      const moved = await tx.update(students).set(graduate ? { status: "graduated" as const } : { classArmId: to!.id })
        .where(and(eq(students.campusId, c.campusId), eq(students.classArmId, from.id), eq(students.status, "active"), inArray(students.id, ids))).returning({ id: students.id });
      if (moved.length !== ids.length) throw new Error("stale");
      await tx.insert(auditLogs).values({ actorProfileId: c.me.profile.id, campusId: c.campusId, action: graduate ? "class_graduated" : "class_promoted", entityType: "class_arm", entityId: from.id, metadata: { from: from.id, to: graduate ? "graduated" : to!.id, studentIds: ids } });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "stale") return fail("The class list has changed. Nothing was moved; reload and try again.", 409);
    console.error("Promotion failed", error);
    return fail("Nothing was moved. Please try again.", 503);
  }
  return NextResponse.json({ ok: true, moved: ids.length });
}
