import { isDuplicate } from "@/lib/db-errors";
import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, classArms, guardians, schoolClasses, studentGuardians, students } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";
import { remember } from "@/lib/password-vault";
import { generateStudentPassword, hashStudentPassword } from "@/lib/student-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const campusManagers = ["super_admin", "head_of_campus", "campus_admin"] as const;
function canManage(role: string) { return campusManagers.includes(role as (typeof campusManagers)[number]); }
function value(input: unknown, max: number) { return typeof input === "string" ? input.trim().slice(0, max) : ""; }

export async function GET(request: NextRequest) {
  const campusSlug = request.nextUrl.searchParams.get("campus") ?? "";
  const identity = await getPortalIdentity({ campusSlug });
  if (!identity) return NextResponse.json({ error: "Please sign in with an authorised campus account." }, { status: 401 });
  if (identity.profile.forcePasswordChange) return NextResponse.json({ error: "Change your initial password before using school services." }, { status: 403 });
  if (!canManage(identity.role) || !identity.campus) return NextResponse.json({ error: "Your role cannot view the student register." }, { status: 403 });

  const rows = await db
    .select({
      id: students.id,
      admissionNumber: students.admissionNumber,
      firstName: students.firstName,
      middleName: students.middleName,
      lastName: students.lastName,
      dateOfBirth: students.dateOfBirth,
      gender: students.gender,
      classArmId: students.classArmId,
      className: schoolClasses.name,
      armName: classArms.name,
      guardianName: guardians.fullName,
      guardianRelationship: studentGuardians.relationship,
      guardianPhone: guardians.phone,
      guardianEmail: guardians.email,
      photographUrl: students.photographUrl,
      status: students.status,
      admissionDate: students.admissionDate,
    })
    .from(students)
    .leftJoin(classArms, eq(students.classArmId, classArms.id))
    .leftJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
    .leftJoin(studentGuardians, and(eq(studentGuardians.studentId, students.id), eq(studentGuardians.primaryContact, true)))
    .leftJoin(guardians, eq(studentGuardians.guardianId, guardians.id))
    .where(eq(students.campusId, identity.campus.id))
    .orderBy(asc(students.lastName), asc(students.firstName));
  return NextResponse.json({ students: rows });
}

export async function POST(request: NextRequest) {
  const campusSlug = request.nextUrl.searchParams.get("campus") ?? "";
  const identity = await getPortalIdentity({ campusSlug });
  if (!identity) return NextResponse.json({ error: "Please sign in with an authorised campus account." }, { status: 401 });
  if (identity.profile.forcePasswordChange) return NextResponse.json({ error: "Change your initial password before using school services." }, { status: 403 });
  if (!canManage(identity.role) || !identity.campus) return NextResponse.json({ error: "Your role cannot create student records." }, { status: 403 });

  let body: Record<string, unknown>;
  try {
    if (Number(request.headers.get("content-length") ?? 0) > 18_000) return NextResponse.json({ error: "The student record is too large." }, { status: 413 });
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Submit a valid student record." }, { status: 400 });
  }

  const admissionNumber = value(body.admissionNumber, 60).toUpperCase();
  const firstName = value(body.firstName, 80);
  const middleName = value(body.middleName, 80);
  const lastName = value(body.lastName, 80);
  const dateOfBirth = value(body.dateOfBirth, 10);
  const gender = value(body.gender, 30);
  const address = value(body.address, 900);
  const emergencyInformation = value(body.emergencyInformation, 1500);
  const admissionDate = value(body.admissionDate, 10);
  const previousSchool = value(body.previousSchool, 180);
  const classArmId = value(body.classArmId, 50);
  const guardianName = value(body.guardianName, 180);
  const relationship = value(body.relationship, 60);
  const guardianPhone = value(body.guardianPhone, 40);
  const guardianEmail = value(body.guardianEmail, 254).toLowerCase();
  const guardianAddress = value(body.guardianAddress, 900);
  const isDate = (input: string) => /^\d{4}-\d{2}-\d{2}$/.test(input) && !Number.isNaN(Date.parse(`${input}T00:00:00.000Z`));

  if (!/^[A-Z0-9/-]{2,60}$/.test(admissionNumber) || firstName.length < 1 || lastName.length < 1 || !isDate(dateOfBirth) || new Date(`${dateOfBirth}T00:00:00Z`) > new Date() || !["Female", "Male"].includes(gender) || !isDate(admissionDate) || guardianName.length < 2 || relationship.length < 2 || guardianPhone.length < 7 || !/^\S+@\S+\.\S+$/.test(guardianEmail)) {
    return NextResponse.json({ error: "Complete the required student and guardian fields with valid dates and contact details." }, { status: 422 });
  }
  if (classArmId && !/^[0-9a-f-]{36}$/i.test(classArmId)) return NextResponse.json({ error: "Choose a valid class and arm." }, { status: 422 });

  try {
    if (classArmId) {
      const [assignedArm] = await db.select({ id: classArms.id }).from(classArms)
        .innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
        .where(and(eq(classArms.id, classArmId), eq(schoolClasses.campusId, identity.campus.id), eq(classArms.active, true), eq(schoolClasses.active, true)))
        .limit(1);
      if (!assignedArm) return NextResponse.json({ error: "The selected class arm does not belong to this campus." }, { status: 422 });
    }

    const password = generateStudentPassword(admissionDate);
    const { salt, hash } = hashStudentPassword(password);

    const created = await db.transaction(async (tx) => {
      const [student] = await tx.insert(students).values({
        campusId: identity.campus!.id,
        admissionNumber,
        passwordSalt: salt,
        passwordHash: hash,
        credentialsUpdatedAt: new Date(),
        firstName,
        middleName: middleName || null,
        lastName,
        dateOfBirth,
        gender,
        address: address || null,
        emergencyInformation: emergencyInformation || null,
        admissionDate,
        previousSchool: previousSchool || null,
        classArmId: classArmId || null,
      }).returning({ id: students.id, admissionNumber: students.admissionNumber, firstName: students.firstName, middleName: students.middleName, lastName: students.lastName, dateOfBirth: students.dateOfBirth, gender: students.gender, classArmId: students.classArmId, status: students.status, admissionDate: students.admissionDate });
      const [guardian] = await tx.insert(guardians).values({ fullName: guardianName, phone: guardianPhone, email: guardianEmail, address: guardianAddress || address || null }).returning({ id: guardians.id });
      await tx.insert(studentGuardians).values({ studentId: student.id, guardianId: guardian.id, relationship, primaryContact: true, receivesNotifications: true });
      await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: identity.campus!.id, action: "student_registered", entityType: "student", entityId: student.id, metadata: { admissionNumber, classArmId: classArmId || null } });
      return { ...student, guardianName, guardianPhone, guardianEmail, guardianRelationship: relationship };
    });
    await remember(created.id, password);
    return NextResponse.json({ ok: true, student: created, password }, { status: 201 });
  } catch (error) {
    if (isDuplicate(error)) return NextResponse.json({ error: "That admission number is already registered in this campus." }, { status: 409 });
    console.error("Student registration failed", error);
    return NextResponse.json({ error: "The student record could not be saved." }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest) {
  const campusSlug = request.nextUrl.searchParams.get("campus") ?? "";
  const identity = await getPortalIdentity({ campusSlug });
  if (!identity) return NextResponse.json({ error: "Please sign in with an authorised campus account." }, { status: 401 });
  if (identity.profile.forcePasswordChange) return NextResponse.json({ error: "Change your initial password first." }, { status: 403 });
  if (!canManage(identity.role) || !identity.campus) return NextResponse.json({ error: "Your role cannot edit student records." }, { status: 403 });

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Submit a valid student record." }, { status: 400 }); }
  if (body && Array.isArray(body.ids)) return bulkUpdate(body, identity.profile.id, identity.campus.id);
  const id = value(body.id, 50);
  const firstName = value(body.firstName, 80);
  const middleName = value(body.middleName, 80);
  const lastName = value(body.lastName, 80);
  const classArmId = value(body.classArmId, 50);
  const status = (["active", "graduated", "withdrawn", "transferred"] as const).find((item) => item === body.status);
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(id) || !firstName || !lastName || !status || (classArmId && !uuid.test(classArmId))) return NextResponse.json({ error: "Enter the pupil's names, class and status." }, { status: 422 });

  try {
    const [current] = await db.select({ classArmId: students.classArmId }).from(students).where(and(eq(students.id, id), eq(students.campusId, identity.campus.id))).limit(1);
    if (!current) return NextResponse.json({ error: "That pupil is outside this campus." }, { status: 404 });
    if (classArmId && classArmId !== current.classArmId) {
      const [arm] = await db.select({ id: classArms.id }).from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
        .where(and(eq(classArms.id, classArmId), eq(schoolClasses.campusId, identity.campus.id), eq(classArms.active, true), eq(schoolClasses.active, true))).limit(1);
      if (!arm) return NextResponse.json({ error: "Choose a class in this campus." }, { status: 422 });
    }
    await db.transaction(async (tx) => {
      await tx.update(students).set({ firstName, middleName: middleName || null, lastName, classArmId: classArmId || null, status }).where(eq(students.id, id));
      await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: identity.campus!.id, action: "student_updated", entityType: "student", entityId: id, metadata: { previousClassArmId: current.classArmId, classArmId, status } });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Student update failed", error);
    return NextResponse.json({ error: "The student record could not be saved." }, { status: 503 });
  }
}

/** Moves many pupils to one arm, or gives them one status. All or nothing. */
async function bulkUpdate(body: Record<string, unknown>, actorProfileId: string, campusId: string) {
  const uuid = /^[0-9a-f-]{36}$/;
  const ids = [...new Set((body.ids as unknown[]).map((id) => value(id, 50).toLowerCase()))];
  const classArmId = value(body.classArmId, 50);
  const status = (["active", "graduated", "withdrawn", "transferred"] as const).find((item) => item === body.status);
  if (!ids.length || ids.length > 5000 || !ids.every((id) => uuid.test(id)) || Boolean(classArmId) === Boolean(status) || (classArmId && !uuid.test(classArmId))) {
    return NextResponse.json({ error: "Select pupils and one change to make." }, { status: 422 });
  }
  try {
    if (classArmId) {
      const [arm] = await db.select({ id: classArms.id }).from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
        .where(and(eq(classArms.id, classArmId), eq(schoolClasses.campusId, campusId), eq(classArms.active, true), eq(schoolClasses.active, true))).limit(1);
      if (!arm) return NextResponse.json({ error: "Choose a class in this campus." }, { status: 422 });
    }
    const scope = and(inArray(students.id, ids), eq(students.campusId, campusId));
    const done = await db.transaction(async (tx) => {
      const current = await tx.select({ id: students.id, classArmId: students.classArmId, status: students.status }).from(students).where(scope).for("update");
      if (current.length !== ids.length) return false;
      await tx.update(students).set(status ? { status } : { classArmId }).where(scope);
      // One audit row per pupil keeps the previous values for each.
      await tx.insert(auditLogs).values(current.map((pupil) => ({ actorProfileId, campusId, action: "student_updated", entityType: "student", entityId: pupil.id, metadata: { bulk: true, previousClassArmId: pupil.classArmId, previousStatus: pupil.status, classArmId: classArmId || pupil.classArmId, status: status ?? pupil.status } })));
      return true;
    });
    if (!done) return NextResponse.json({ error: "Some pupils are not in this campus. Reload and try again." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Bulk student update failed", error);
    return NextResponse.json({ error: "The student records could not be saved." }, { status: 503 });
  }
}
