import { remember } from "@/lib/password-vault";
import { and, eq, ne } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { auditLogs, campusMemberships, classArms, classTeachers, profiles, schoolClasses, staff, teacherAssignments } from "@/db/schema";
import { generateTempPassword } from "@/lib/auth-admin";
import { isUuid, text } from "@/lib/admin-guard";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";
const fail = (error: string, status = 422) => NextResponse.json({ error }, { status });
const senior: string[] = ["head_of_campus", "campus_admin"];
const roles = ["teacher", "staff", "head_of_campus", "campus_admin"] as const;

async function authorize(request: NextRequest) {
  const identity = await getPortalIdentity({ campusSlug: request.nextUrl.searchParams.get("campus") ?? "" });
  if (!identity?.campus || identity.profile.forcePasswordChange || !["super_admin", ...senior].includes(identity.role)) return null;
  return { ...identity, campus: identity.campus };
}

export async function GET(request: NextRequest) {
  const me = await authorize(request);
  if (!me) return fail("Administrator access is required.", 403);
  const [people, arms, classTeacherRows, memberships] = await Promise.all([
    db.select({ id: staff.id, name: staff.fullName, email: staff.contactEmail, profileId: staff.profileId }).from(staff).where(and(eq(staff.campusId, me.campus.id), eq(staff.active, true))),
    db.select({ id: classArms.id, className: schoolClasses.name, armName: classArms.name }).from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id)).where(eq(schoolClasses.campusId, me.campus.id)),
    db.select({ classArmId: classTeachers.classArmId, staffId: classTeachers.staffId }).from(classTeachers).innerJoin(staff, eq(classTeachers.staffId, staff.id)).where(eq(staff.campusId, me.campus.id)),
    db.select({ profileId: campusMemberships.profileId, role: campusMemberships.role }).from(campusMemberships).where(and(eq(campusMemberships.campusId, me.campus.id), eq(campusMemberships.active, true), ne(campusMemberships.role, "parent"))),
  ]);
  return NextResponse.json({ arms, classTeachers: classTeacherRows, staff: people.map((p) => ({ ...p, role: memberships.find((m) => m.profileId === p.profileId)?.role ?? null })) });
}

export async function POST(request: NextRequest) {
  const me = await authorize(request);
  if (!me) return fail("Administrator access is required.", 403);
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const action = text(body.action, 30);
  const log = (entityId: string) => db.insert(auditLogs).values({ actorProfileId: me.profile.id, campusId: me.campus.id, action, entityType: "staff_access", entityId });

  if (action === "remove_class_teacher" || action === "set_class_teacher") {
    if (!isUuid(body.classArmId)) return fail("Choose a class.");
    const [arm] = await db.select({ id: classArms.id }).from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id)).where(and(eq(classArms.id, body.classArmId), eq(schoolClasses.campusId, me.campus.id)));
    if (!arm) return fail("Class not found.", 404);
    if (action === "remove_class_teacher") await db.delete(classTeachers).where(eq(classTeachers.classArmId, arm.id));
    else {
      if (!isUuid(body.staffId)) return fail("Choose a staff member.");
      const [person] = await db.select({ id: staff.id }).from(staff).where(and(eq(staff.id, body.staffId), eq(staff.campusId, me.campus.id), eq(staff.active, true)));
      if (!person) return fail("Staff member not found.", 404);
      await db.insert(classTeachers).values({ classArmId: arm.id, staffId: person.id }).onConflictDoUpdate({ target: classTeachers.classArmId, set: { staffId: person.id } });
    }
    await log(arm.id);
    return NextResponse.json({ ok: true });
  }

  if (action === "remove_assignment") {
    if (!isUuid(body.assignmentId)) return fail("Choose an assignment.");
    const [row] = await db.select({ id: teacherAssignments.id }).from(teacherAssignments).innerJoin(staff, eq(teacherAssignments.staffId, staff.id)).where(and(eq(teacherAssignments.id, body.assignmentId), eq(staff.campusId, me.campus.id)));
    if (!row) return fail("Assignment not found.", 404);
    await db.delete(teacherAssignments).where(eq(teacherAssignments.id, row.id));
    await log(row.id);
    return NextResponse.json({ ok: true });
  }

  if (action !== "set_login" && action !== "remove_login") return fail("Unsupported action.", 400);
  if (!isUuid(body.staffId)) return fail("Choose a staff member.");
  const [person] = await db.select().from(staff).where(and(eq(staff.id, body.staffId), eq(staff.campusId, me.campus.id)));
  if (!person) return fail("Staff member not found.", 404);
  if (person.profileId === me.profile.id) return fail("You cannot change your own access.", 403);
  const current = person.profileId ? await db.select({ role: campusMemberships.role }).from(campusMemberships).where(and(eq(campusMemberships.profileId, person.profileId), eq(campusMemberships.campusId, me.campus.id), eq(campusMemberships.active, true))) : [];
  const role = roles.find((r) => r === body.role);
  if (action === "set_login" && !role) return fail("Choose a role.");
  if (me.role !== "super_admin" && (senior.includes(role ?? "") || current.some((m) => senior.includes(m.role)))) return fail("Only the Super Admin can manage heads and admins.", 403);

  let createdAuthId = "";
  let password = "";
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const email = (person.contactEmail ?? "").toLowerCase();
  let existingProfileId = "";
  if (action === "set_login" && !person.profileId && email) {
    const [known] = await db.select({ id: profiles.id, systemRole: profiles.systemRole }).from(profiles).where(eq(profiles.email, email));
    if (known) {
      const roleRows = await db.select({ role: campusMemberships.role }).from(campusMemberships).where(eq(campusMemberships.profileId, known.id));
      if (known.systemRole === "super_admin" || !roleRows.some((r) => r.role === "parent")) return fail("This email already has an account.", 409);
      existingProfileId = known.id;
    }
  }
  if (action === "set_login" && !person.profileId && !existingProfileId) {
    if (!email) return fail("The staff member needs an email address.");
    password = generateTempPassword();
    if (!url || !key) return fail("SUPABASE_SERVICE_ROLE_KEY must be set to create logins.", 503);
    const response = await fetch(`${url}/auth/v1/admin/users`, { method: "POST", headers, body: JSON.stringify({ email, password, email_confirm: true }) });
    createdAuthId = response.ok ? (await response.json()).id : "";
    if (!createdAuthId) return fail("The login could not be created. The email may already have an account.", 409);
  }
  try {
    await db.transaction(async (tx) => {
      let profileId = person.profileId;
      if (existingProfileId) {
        profileId = existingProfileId;
        await tx.update(staff).set({ profileId }).where(eq(staff.id, person.id));
      }
      if (createdAuthId) {
        const [profile] = await tx.insert(profiles).values({ authUserId: createdAuthId, email, fullName: person.fullName, forcePasswordChange: true }).returning({ id: profiles.id });
        profileId = profile.id;
        await tx.update(staff).set({ profileId }).where(eq(staff.id, person.id));
      }
      if (!profileId) return;
      await tx.update(campusMemberships).set({ active: false }).where(and(eq(campusMemberships.profileId, profileId), eq(campusMemberships.campusId, me.campus.id), ne(campusMemberships.role, "parent")));
      if (action === "set_login" && role) await tx.insert(campusMemberships).values({ profileId, campusId: me.campus.id, role }).onConflictDoUpdate({ target: [campusMemberships.profileId, campusMemberships.campusId, campusMemberships.role], set: { active: true } });
    });
  } catch {
    if (createdAuthId) await fetch(`${url}/auth/v1/admin/users/${createdAuthId}`, { method: "DELETE", headers });
    return fail("Access was not saved. This campus may already have a head, or the email is already in use.", 409);
  }
  if (createdAuthId) await remember(createdAuthId, password);
  await log(person.id);
  return NextResponse.json({ ok: true, login: createdAuthId ? { email, password } : undefined, message: existingProfileId ? "Saved. This person already has a parent login, so their password stays the same." : "Saved." });
}
