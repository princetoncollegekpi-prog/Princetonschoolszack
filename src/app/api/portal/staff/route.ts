import { remember } from "@/lib/password-vault";
import { isDuplicate } from "@/lib/db-errors";
import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, ne, or } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { auditLogs, campusMemberships, classTeachers, profiles, staff, teacherAssignments } from "@/db/schema";
import { createAuthUser, deleteAuthUser } from "@/lib/auth-admin";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const managers = ["super_admin", "head_of_campus", "campus_admin"] as const;
const value = (input: unknown, max: number) => typeof input === "string" ? input.trim().slice(0, max) : "";
const validDate = (input: string) => !input || (/^\d{4}-\d{2}-\d{2}$/.test(input) && !Number.isNaN(Date.parse(`${input}T00:00:00.000Z`)));

async function authorize(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("campus") ?? "";
  const identity = await getPortalIdentity({ campusSlug: slug });
  if (!identity || identity.profile.forcePasswordChange || !identity.campus || !managers.includes(identity.role as (typeof managers)[number])) return null;
  return identity;
}

export async function GET(request: NextRequest) {
  const identity = await authorize(request);
  if (!identity) return NextResponse.json({ error: "Authorised campus administrator access is required." }, { status: 403 });
  const rows = await db.select({ id: staff.id, staffNumber: staff.staffNumber, fullName: staff.fullName, contactEmail: staff.contactEmail, contactPhone: staff.contactPhone, department: staff.department, designation: staff.designation, employmentDate: staff.employmentDate, active: staff.active, profileId: staff.profileId, photographUrl: staff.photographUrl })
    .from(staff).where(eq(staff.campusId, identity.campus!.id)).orderBy(asc(staff.fullName), asc(staff.staffNumber)).limit(1000);
  return NextResponse.json({ staff: rows });
}

export async function POST(request: NextRequest) {
  const identity = await authorize(request);
  if (!identity) return NextResponse.json({ error: "Authorised campus administrator access is required." }, { status: 403 });
  let body: { staff?: unknown; record?: unknown };
  try { if (Number(request.headers.get("content-length") ?? 0) > 5_500_000) return NextResponse.json({ error: "Staff import exceeds 5 MB." }, { status: 413 }); body = await request.json(); }
  catch { return NextResponse.json({ error: "Submit valid staff data." }, { status: 400 }); }
  const inputRows = Array.isArray(body.staff) ? body.staff : body.record && typeof body.record === "object" ? [body.record] : [];
  if (!inputRows.length || inputRows.length > 500) return NextResponse.json({ error: "Import or register between 1 and 500 staff records." }, { status: 422 });
  const rows = inputRows.map((input, index) => {
    const row = input && typeof input === "object" ? input as Record<string, unknown> : {};
    return { rowNumber: index + 2, staffNumber: value(row.staffNumber, 60).toUpperCase(), fullName: value(row.fullName, 180), contactEmail: value(row.contactEmail, 254).toLowerCase(), contactPhone: value(row.contactPhone, 40), department: value(row.department, 100), designation: value(row.designation, 100), employmentDate: value(row.employmentDate, 10) };
  });
  for (const row of rows) {
    if (!/^[A-Z0-9/-]{2,60}$/.test(row.staffNumber) || row.fullName.length < 2 || !/^\S+@\S+\.\S+$/.test(row.contactEmail) || row.contactPhone.length < 7 || !validDate(row.employmentDate)) {
      return NextResponse.json({ error: `CSV row ${row.rowNumber} needs a staff number, full name, valid email/phone, and a valid employment date. No records were imported.` }, { status: 422 });
    }
  }
  const record = !Array.isArray(body.staff) ? body.record as Record<string, unknown> : null;
  if (record?.role) return registerWithLogin(identity, rows[0], record);
  const seen = new Set<string>();
  const uniqueRows = rows.filter((row) => { if (seen.has(row.staffNumber)) return false; seen.add(row.staffNumber); return true; });
  const existing = await db.select({ staffNumber: staff.staffNumber }).from(staff).where(and(eq(staff.campusId, identity.campus!.id), inArray(staff.staffNumber, uniqueRows.map((row) => row.staffNumber))));
  const existingNumbers = new Set(existing.map((row) => row.staffNumber));
  const newRows = uniqueRows.filter((row) => !existingNumbers.has(row.staffNumber));
  const skipped = rows.length - newRows.length;
  if (!newRows.length) return NextResponse.json({ ok: true, created: 0, skipped, message: "All staff numbers already exist; no existing staff records were overwritten." });
  try {
    const created = await db.transaction(async (tx) => {
      const entries = newRows.map((row) => ({ id: randomUUID(), profileId: null, campusId: identity.campus!.id, staffNumber: row.staffNumber, fullName: row.fullName, contactEmail: row.contactEmail, contactPhone: row.contactPhone, department: row.department || null, designation: row.designation || null, employmentDate: row.employmentDate || null, active: true }));
      await tx.insert(staff).values(entries);
      await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: identity.campus!.id, action: "staff_directory_imported", entityType: "staff_import", metadata: { created: entries.length, skipped, staffNumbers: entries.map((entry) => entry.staffNumber) } });
      return entries.map(({ id, staffNumber, fullName }) => ({ id, staffNumber, fullName }));
    });
    return NextResponse.json({ ok: true, created: created.length, skipped, message: `${created.length} staff records created; ${skipped} duplicate staff numbers skipped. Auth accounts must be linked separately.` }, { status: 201 });
  } catch (error) {
    if (isDuplicate(error)) return NextResponse.json({ error: "A duplicate staff number appeared during import. No batch records were changed." }, { status: 409 });
    console.error("Staff directory import failed", error);
    return NextResponse.json({ error: "Staff batch could not be committed." }, { status: 503 });
  }
}

async function registerWithLogin(identity: NonNullable<Awaited<ReturnType<typeof authorize>>>, row: { staffNumber: string; fullName: string; contactEmail: string; contactPhone: string; department: string; designation: string; employmentDate: string }, input: Record<string, unknown>) {
  const fail = (error: string, status = 422) => NextResponse.json({ error }, { status });
  const role = (["teacher", "staff", "head_of_campus", "campus_admin"] as const).find((r) => r === input.role);
  if (!role) return fail("Choose a valid role.");
  if (identity.role !== "super_admin" && (role === "head_of_campus" || role === "campus_admin")) return fail("Only the Super Admin can create heads and admins.", 403);
  const password = typeof input.password === "string" ? input.password : "";
  if (!password || password !== input.confirmPassword) return fail("Enter matching temporary passwords.");
  const campusId = identity.campus!.id;
  const email = row.contactEmail;
  const active = input.accountStatus !== "inactive";
  const [sameStaff] = await db.select({ id: staff.id }).from(staff).where(and(eq(staff.campusId, campusId), or(eq(staff.staffNumber, row.staffNumber), eq(staff.contactEmail, email)))).limit(1);
  if (sameStaff) return fail("A staff record with this staff number or email already exists.", 409);
  const [sameProfile] = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.email, email)).limit(1);
  if (sameProfile) return fail("This email already has an account. Register without a login, then link it under Logins and roles.", 409);
  const authUserId = await createAuthUser(email, password);
  if (!authUserId) return fail("The login could not be created, so nothing was saved. Check the email and the server's Supabase settings.", 503);
  try {
    await db.transaction(async (tx) => {
      const [profile] = await tx.insert(profiles).values({ authUserId, email, fullName: row.fullName, forcePasswordChange: true }).returning({ id: profiles.id });
      const [person] = await tx.insert(staff).values({ profileId: profile.id, campusId, staffNumber: row.staffNumber, fullName: row.fullName, contactEmail: email, contactPhone: row.contactPhone, department: row.department || null, designation: row.designation || null, employmentDate: row.employmentDate || null, active: true }).returning({ id: staff.id });
      await tx.insert(campusMemberships).values({ profileId: profile.id, campusId, role, active });
      await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId, action: "staff_registered_with_login", entityType: "staff", entityId: person.id, metadata: { role, active } });
    });
  } catch (error) {
    await deleteAuthUser(authUserId);
    if (isDuplicate(error)) return fail("Duplicate staff number or email, or this campus already has a head. Nothing was saved.", 409);
    console.error("Staff registration failed", error);
    return fail("Registration failed. Nothing was saved.", 503);
  }
  await remember(authUserId, password);
  return NextResponse.json({ ok: true, message: `${row.fullName} registered. ${active ? "They can sign in now and must change the temporary password." : "The login is inactive until you set their role under Logins and roles."}` }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const identity = await authorize(request);
  if (!identity) return NextResponse.json({ error: "Authorised campus administrator access is required." }, { status: 403 });
  const fail = (error: string, status = 422) => NextResponse.json({ error }, { status });
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const id = value(body.id, 50);
  const staffNumber = value(body.staffNumber, 60).toUpperCase(), fullName = value(body.fullName, 180);
  const contactEmail = value(body.contactEmail, 254).toLowerCase(), contactPhone = value(body.contactPhone, 40);
  const department = value(body.department, 100), designation = value(body.designation, 100), employmentDate = value(body.employmentDate, 10);
  const active = body.active !== "false" && body.active !== false;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[A-Z0-9/-]{2,60}$/.test(staffNumber) || fullName.length < 2 || !/^\S+@\S+\.\S+$/.test(contactEmail) || contactPhone.length < 7 || !validDate(employmentDate)) {
    return fail("Enter a staff number, full name, valid email and phone, and a valid date.");
  }
  const campusId = identity.campus!.id;
  const [person] = await db.select({ id: staff.id, profileId: staff.profileId }).from(staff).where(and(eq(staff.id, id), eq(staff.campusId, campusId))).limit(1);
  if (!person) return fail("Staff member not found.", 404);
  const self = person.profileId === identity.profile.id;
  if (self && !active) return fail("You cannot mark yourself as having left.", 403);
  if (!self && identity.role !== "super_admin" && person.profileId) {
    const roles = await db.select({ role: campusMemberships.role }).from(campusMemberships).where(and(eq(campusMemberships.profileId, person.profileId), eq(campusMemberships.campusId, campusId), eq(campusMemberships.active, true)));
    if (roles.some((r) => r.role === "head_of_campus" || r.role === "campus_admin")) return fail("Only the Super Admin can change heads and admins.", 403);
  }
  try {
    await db.transaction(async (tx) => {
      await tx.update(staff).set({ staffNumber, fullName, contactEmail, contactPhone, department: department || null, designation: designation || null, employmentDate: employmentDate || null, active }).where(eq(staff.id, id));
      if (person.profileId) await tx.update(profiles).set({ fullName }).where(eq(profiles.id, person.profileId));
      if (!active) {
        // Leaving removes staff access and duties. Records they entered stay.
        if (person.profileId) await tx.update(campusMemberships).set({ active: false }).where(and(eq(campusMemberships.profileId, person.profileId), eq(campusMemberships.campusId, campusId), ne(campusMemberships.role, "parent")));
        await tx.delete(classTeachers).where(eq(classTeachers.staffId, id));
        await tx.delete(teacherAssignments).where(eq(teacherAssignments.staffId, id));
      }
      await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId, action: "staff_updated", entityType: "staff", entityId: id, metadata: { staffNumber, active } });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isDuplicate(error)) return fail("Another staff member already has that staff number.", 409);
    console.error("Staff update failed", error);
    return fail("The staff record could not be saved.", 503);
  }
}
