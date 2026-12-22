import { and, eq, inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { auditLogs, classArms, schoolClasses, staff, subjects, teacherAssignments } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const managers = ["super_admin", "head_of_campus", "campus_admin"];

export async function GET(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("campus") ?? "";
  const identity = await getPortalIdentity({ campusSlug: slug });
  if (!identity?.campus || !managers.includes(identity.role)) return NextResponse.json({ error: "Authorised campus administrator access is required." }, { status: 403 });
  const assignments = await db.select({ id: teacherAssignments.id, staffId: teacherAssignments.staffId, staffName: staff.fullName, staffNumber: staff.staffNumber, classArmId: teacherAssignments.classArmId, className: schoolClasses.name, armName: classArms.name, subjectId: teacherAssignments.subjectId, subjectName: subjects.name, active: teacherAssignments.active })
    .from(teacherAssignments)
    .innerJoin(staff, eq(teacherAssignments.staffId, staff.id))
    .innerJoin(classArms, eq(teacherAssignments.classArmId, classArms.id))
    .innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
    .innerJoin(subjects, eq(teacherAssignments.subjectId, subjects.id))
    .where(eq(staff.campusId, identity.campus.id));
  return NextResponse.json({ assignments });
}

export async function POST(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("campus") ?? "";
  const identity = await getPortalIdentity({ campusSlug: slug });
  if (!identity?.campus || identity.profile.forcePasswordChange || !managers.includes(identity.role)) return NextResponse.json({ error: "Only campus administrators can assign class teachers." }, { status: 403 });
  let body: { staffId?: unknown; classArmIds?: unknown; subjectIds?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Submit a valid assignment." }, { status: 400 }); }
  const uuid = /^[0-9a-f-]{36}$/i;
  const ids = (input: unknown) => Array.isArray(input) ? [...new Set(input.filter((id): id is string => typeof id === "string" && uuid.test(id)))].slice(0, 200) : [];
  const staffId = typeof body.staffId === "string" && uuid.test(body.staffId) ? body.staffId : "";
  const armIds = ids(body.classArmIds), subjectIds = ids(body.subjectIds);
  if (!staffId || !armIds.length || !subjectIds.length) return NextResponse.json({ error: "Choose a staff member, at least one class arm and one subject." }, { status: 422 });

  const [teacher] = await db.select({ id: staff.id }).from(staff).where(and(eq(staff.id, staffId), eq(staff.campusId, identity.campus.id), eq(staff.active, true))).limit(1);
  const arms = await db.select({ id: classArms.id }).from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id)).where(and(inArray(classArms.id, armIds), eq(schoolClasses.campusId, identity.campus.id), eq(classArms.active, true)));
  const found = await db.select({ id: subjects.id }).from(subjects).where(and(inArray(subjects.id, subjectIds), eq(subjects.active, true)));
  if (!teacher || arms.length !== armIds.length || found.length !== subjectIds.length) return NextResponse.json({ error: "The selected staff, class or subject is outside this campus." }, { status: 404 });

  try {
    const added = await db.insert(teacherAssignments).values(armIds.flatMap((classArmId) => subjectIds.map((subjectId) => ({ staffId, classArmId, subjectId, active: true })))).onConflictDoNothing().returning({ id: teacherAssignments.id });
    await db.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: identity.campus.id, action: "teacher_assignment_created", entityType: "teacher_assignment", entityId: staffId, metadata: { classArmIds: armIds, subjectIds, added: added.length } });
    return NextResponse.json({ ok: true, message: `${added.length} new assignment(s) saved; existing ones were left as they were.` });
  } catch {
    return NextResponse.json({ error: "The assignments could not be saved." }, { status: 503 });
  }
}
