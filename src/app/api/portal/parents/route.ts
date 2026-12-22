import { remember } from "@/lib/password-vault";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { auditLogs, campusMemberships, classArms, guardians, profiles, schoolClasses, staff, studentGuardians, students } from "@/db/schema";
import { isUuid, text } from "@/lib/admin-guard";
import { authAdminReady, createAuthUser, deleteAuthUser, setAuthEmail, setAuthPassword } from "@/lib/auth-admin";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";
const fail = (error: string, status = 422) => NextResponse.json({ error }, { status });

/** A parent is every guardian record in this campus that shares one email address. */
async function context(request: NextRequest) {
  const me = await getPortalIdentity({ campusSlug: request.nextUrl.searchParams.get("campus") ?? "" });
  if (!me?.campus || me.profile.forcePasswordChange || !["super_admin", "head_of_campus", "campus_admin"].includes(me.role)) return null;
  const campusId = me.campus.id;
  const rows = await db.select({
    id: guardians.id, name: guardians.fullName, email: guardians.email, phone: guardians.phone, profileId: guardians.profileId,
    firstName: students.firstName, lastName: students.lastName, admissionNumber: students.admissionNumber, status: students.status,
    className: schoolClasses.name, armName: classArms.name,
  }).from(guardians)
    .innerJoin(studentGuardians, eq(studentGuardians.guardianId, guardians.id))
    .innerJoin(students, eq(studentGuardians.studentId, students.id))
    .leftJoin(classArms, eq(students.classArmId, classArms.id))
    .leftJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
    .where(eq(students.campusId, campusId)).orderBy(asc(guardians.fullName), asc(students.firstName));
  const members = await db.select({ profileId: campusMemberships.profileId }).from(campusMemberships)
    .where(and(eq(campusMemberships.campusId, campusId), eq(campusMemberships.role, "parent"), eq(campusMemberships.active, true)));
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    const key = row.email?.trim().toLowerCase() || row.id;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const parents = [...groups.values()].map((group) => {
    const linked = group.find((g) => g.profileId && members.some((m) => m.profileId === g.profileId))?.profileId ?? null;
    return {
      id: group[0].id, name: group[0].name, email: group[0].email ?? "", phone: group[0].phone ?? "",
      guardianIds: [...new Set(group.map((g) => g.id))], profileId: linked,
      hasLogin: !!linked, unlinked: linked ? group.filter((g) => g.profileId !== linked).length : 0,
      children: group.map((g) => `${g.firstName} ${g.lastName} (${g.admissionNumber}, ${g.status !== "active" ? g.status : g.className ? `${g.className} ${g.armName}` : "no class"})`),
    };
  });
  return { me, campusId, parents };
}

export async function GET(request: NextRequest) {
  const c = await context(request);
  if (!c) return fail("Administrator access is required.", 403);
  return NextResponse.json({ parents: c.parents.map((p) => ({ id: p.id, name: p.name, email: p.email, phone: p.phone, hasLogin: p.hasLogin, unlinked: p.unlinked, children: p.children })) });
}

export async function POST(request: NextRequest) {
  const c = await context(request);
  if (!c) return fail("Administrator access is required.", 403);
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const action = text(body.action, 30);
  const parent = isUuid(body.id) ? c.parents.find((p) => p.guardianIds.includes(body.id as string)) : undefined;
  if (!parent) return fail("Parent not found.", 404);
  const log = () => db.insert(auditLogs).values({ actorProfileId: c.me.profile.id, campusId: c.campusId, action: `parent_${action}`, entityType: "guardian", entityId: parent.id });
  const done = async (message: string) => { await log(); return NextResponse.json({ ok: true, message }); };

  if (action === "update") {
    const fullName = text(body.name, 180), phone = text(body.phone, 40), email = text(body.email, 254).toLowerCase();
    if (fullName.length < 2 || phone.length < 7 || !/^\S+@\S+\.\S+$/.test(email)) return fail("Enter a name, phone number and valid email.");
    // Taking another parent's email would merge two families, and their children, under one login.
    if (c.parents.some((p) => p !== parent && p.email.toLowerCase() === email)) return fail("Another parent record already uses that email.", 409);
    const save = () => db.update(guardians).set({ fullName, phone, email }).where(inArray(guardians.id, parent.guardianIds));
    if (!parent.profileId) { await save(); return done("Saved."); }
    const [profile] = await db.select().from(profiles).where(eq(profiles.id, parent.profileId));
    if (!profile || profile.email === email) { await save(); return done("Saved."); }
    // Same rule as password reset: an administrator must not be able to take over a staff account.
    const [otherRole] = await db.select({ id: campusMemberships.id }).from(campusMemberships).where(and(eq(campusMemberships.profileId, profile.id), ne(campusMemberships.role, "parent")));
    const [staffRecord] = await db.select({ id: staff.id }).from(staff).where(eq(staff.profileId, profile.id));
    if (profile.systemRole === "super_admin" || otherRole || staffRecord) return fail("This person is also staff, so their sign-in email cannot be changed here.", 403);
    const [taken] = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.email, email));
    if (taken) return fail("That email already has an account.", 409);
    if (!(await setAuthEmail(profile.authUserId, email))) return fail("The sign-in email could not be changed.", 503);
    try {
      await db.transaction(async (tx) => {
        await tx.update(profiles).set({ email }).where(eq(profiles.id, profile.id));
        await tx.update(guardians).set({ fullName, phone, email }).where(inArray(guardians.id, parent.guardianIds));
      });
    } catch (error) {
      console.error("Parent email change failed", error);
      await setAuthEmail(profile.authUserId, profile.email);
      return fail("Nothing was saved. Please try again.", 503);
    }
    return done("Saved. They now sign in with the new email and the same password.");
  }

  if (action === "remove_login") {
    if (!parent.profileId) return fail("This parent has no login.");
    const profileId = parent.profileId;
    await db.transaction(async (tx) => {
      await tx.update(guardians).set({ profileId: null }).where(inArray(guardians.id, parent.guardianIds));
      await tx.update(campusMemberships).set({ active: false }).where(and(eq(campusMemberships.profileId, profileId), eq(campusMemberships.campusId, c.campusId), eq(campusMemberships.role, "parent")));
    });
    return done("Access removed.");
  }

  const password = typeof body.password === "string" ? body.password : "";

  if (action === "reset_password") {
    if (!parent.profileId) return fail("This parent has no login.");
    if (password.length < 12) return fail("Enter a temporary password of 12 or more characters.");
    const [profile] = await db.select().from(profiles).where(eq(profiles.id, parent.profileId));
    const [otherRole] = await db.select({ id: campusMemberships.id }).from(campusMemberships).where(and(eq(campusMemberships.profileId, parent.profileId), ne(campusMemberships.role, "parent")));
    const [staffRecord] = await db.select({ id: staff.id }).from(staff).where(eq(staff.profileId, parent.profileId));
    // Otherwise an administrator could take over a colleague's account through the parent list.
    if (!profile || profile.systemRole === "super_admin" || otherRole || staffRecord) return fail("This person is also staff. They must use Forgot password themselves.", 403);
    if (!(await setAuthPassword(profile.authUserId, password))) return fail("The password could not be changed.", 503);
    await remember(profile.authUserId, password);
    await db.update(profiles).set({ forcePasswordChange: true }).where(eq(profiles.id, profile.id));
    return done("Temporary password set. They must change it when they sign in.");
  }

  if (action !== "set_login") return fail("Unsupported action.", 400);
  const email = parent.email.trim().toLowerCase();
  if (!email) return fail("Add an email address first.");
  const [known] = await db.select({ id: profiles.id, systemRole: profiles.systemRole, active: profiles.active }).from(profiles).where(eq(profiles.email, email));
  if (known && (known.systemRole === "super_admin" || !known.active)) return fail("That email cannot be used for a parent login.", 409);
  let authId: string | null = null;
  if (!known) {
    if (password.length < 12) return fail("Enter a temporary password of 12 or more characters.");
    if (!authAdminReady()) return fail("SUPABASE_SERVICE_ROLE_KEY must be set to create logins.", 503);
    authId = await createAuthUser(email, password);
    if (!authId) return fail("The login could not be created. The email may already have an account.", 409);
  }
  try {
    await db.transaction(async (tx) => {
      const profileId = known?.id ?? (await tx.insert(profiles).values({ authUserId: authId!, email, fullName: parent.name, forcePasswordChange: true }).returning({ id: profiles.id }))[0].id;
      await tx.update(guardians).set({ profileId }).where(inArray(guardians.id, parent.guardianIds));
      await tx.insert(campusMemberships).values({ profileId, campusId: c.campusId, role: "parent" })
        .onConflictDoUpdate({ target: [campusMemberships.profileId, campusMemberships.campusId, campusMemberships.role], set: { active: true } });
    });
  } catch (error) {
    console.error("Parent access failed", error);
    if (authId) await deleteAuthUser(authId);
    return fail("Access was not saved.", 503);
  }
  return done(known ? "Saved. This email already had an account, so its password is unchanged." : "Login created.");
}
