import { remember } from "@/lib/password-vault";
import { isDuplicate } from "@/lib/db-errors";
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { auditLogs, classArms, guardians, schoolClasses, studentGuardians, students } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";
import { generateStudentPassword, hashStudentPassword } from "@/lib/student-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const managers = ["super_admin", "head_of_campus", "campus_admin"] as const;
const stringValue = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`));

export async function POST(request: NextRequest) {
  const campusSlug = request.nextUrl.searchParams.get("campus") ?? "";
  const identity = await getPortalIdentity({ campusSlug });
  if (!identity || !identity.campus) return NextResponse.json({ error: "Sign in with an authorised campus administrator account." }, { status: 401 });
  if (identity.profile.forcePasswordChange) return NextResponse.json({ error: "Change your initial password before importing records." }, { status: 403 });
  if (!managers.includes(identity.role as (typeof managers)[number])) return NextResponse.json({ error: "Your role cannot import student records." }, { status: 403 });

  let body: { students?: unknown };
  try {
    if (Number(request.headers.get("content-length") ?? 0) > 5_500_000) return NextResponse.json({ error: "CSV import exceeds the 5 MB limit." }, { status: 413 });
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Submit a valid parsed CSV batch." }, { status: 400 });
  }
  if (!Array.isArray(body.students) || body.students.length < 1 || body.students.length > 500) return NextResponse.json({ error: "Import between 1 and 500 students per batch." }, { status: 422 });

  const rows = body.students.map((input, index) => {
    const row = input && typeof input === "object" ? input as Record<string, unknown> : {};
    return {
      rowNumber: index + 2,
      admissionNumber: stringValue(row.admissionNumber, 60).toUpperCase(),
      username: stringValue(row.username, 60).toLowerCase(),
      password: stringValue(row.password, 256),
      firstName: stringValue(row.firstName, 80),
      middleName: stringValue(row.middleName, 80),
      lastName: stringValue(row.lastName, 80),
      dateOfBirth: stringValue(row.dateOfBirth, 10),
      gender: stringValue(row.gender, 30),
      address: stringValue(row.address, 900),
      admissionDate: stringValue(row.admissionDate, 10),
      previousSchool: stringValue(row.previousSchool, 180),
      classArmId: stringValue(row.classArmId, 50),
      emergencyInformation: stringValue(row.emergencyInformation, 1500),
      guardianName: stringValue(row.guardianName, 180),
      relationship: stringValue(row.relationship, 60),
      guardianPhone: stringValue(row.guardianPhone, 40),
      guardianEmail: stringValue(row.guardianEmail, 254).toLowerCase(),
      guardianAddress: stringValue(row.guardianAddress, 900),
    };
  });

  for (const row of rows) {
    if (!/^[A-Z0-9/-]{2,60}$/.test(row.admissionNumber) || !row.firstName || !row.lastName || !validDate(row.dateOfBirth) || new Date(`${row.dateOfBirth}T00:00:00Z`) > new Date() || !["Female", "Male"].includes(row.gender) || !validDate(row.admissionDate) || row.guardianName.length < 2 || row.relationship.length < 2 || row.guardianPhone.length < 7 || !/^\S+@\S+\.\S+$/.test(row.guardianEmail)) {
      return NextResponse.json({ error: `CSV row ${row.rowNumber} has invalid required student, date, gender or guardian fields. No records were imported.` }, { status: 422 });
    }
    if (row.username && !/^[a-z0-9._-]{3,60}$/.test(row.username)) return NextResponse.json({ error: `CSV row ${row.rowNumber} has an invalid username. Use 3–60 lowercase letters, numbers, dots, hyphens or underscores.` }, { status: 422 });
    if (row.password && row.password.length > 128) return NextResponse.json({ error: `CSV row ${row.rowNumber} has a password outside the 128 character policy.` }, { status: 422 });
    if (row.classArmId && !/^[0-9a-f-]{36}$/i.test(row.classArmId)) return NextResponse.json({ error: `CSV row ${row.rowNumber} has an invalid class-arm ID. No records were imported.` }, { status: 422 });
  }

  const duplicateInFile = new Set<string>();
  const uniqueRows = rows.filter((row) => {
    const admissionKey = `adm:${row.admissionNumber}`;
    const usernameKey = row.username ? `user:${row.username}` : "";
    if (duplicateInFile.has(admissionKey) || (usernameKey && duplicateInFile.has(usernameKey))) return false;
    duplicateInFile.add(admissionKey); if (usernameKey) duplicateInFile.add(usernameKey); return true;
  });
  const armIds = [...new Set(uniqueRows.map((row) => row.classArmId).filter(Boolean))];
  if (armIds.length) {
    const validArms = await db.select({ id: classArms.id }).from(classArms)
      .innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
      .where(and(inArray(classArms.id, armIds), eq(schoolClasses.campusId, identity.campus.id), eq(classArms.active, true), eq(schoolClasses.active, true)));
    const valid = new Set(validArms.map((arm) => arm.id));
    const invalid = uniqueRows.find((row) => row.classArmId && !valid.has(row.classArmId));
    if (invalid) return NextResponse.json({ error: `CSV row ${invalid.rowNumber} assigns a class arm outside this campus. No records were imported.` }, { status: 422 });
  }

  const admissionNumbers = uniqueRows.map((row) => row.admissionNumber);
  const usernames = uniqueRows.map((row) => row.username).filter(Boolean);
  const [current, currentUsernames] = await Promise.all([
    db.select({ admissionNumber: students.admissionNumber }).from(students).where(and(eq(students.campusId, identity.campus.id), inArray(students.admissionNumber, admissionNumbers))),
    usernames.length ? db.select({ username: students.username }).from(students).where(inArray(students.username, usernames)) : Promise.resolve([] as { username: string | null }[]),
  ]);
  const existingNumbers = new Set(current.map((student) => student.admissionNumber));
  const existingUsernames = new Set(currentUsernames.map((student) => student.username).filter(Boolean));
  const newRows = uniqueRows.filter((row) => !existingNumbers.has(row.admissionNumber) && (!row.username || !existingUsernames.has(row.username)));
  const skipped = rows.length - newRows.length;
  if (!newRows.length) return NextResponse.json({ ok: true, created: 0, skipped, message: "All rows already exist in this campus; no student data was overwritten." });

  try {
    // Rows without a password in the file get one generated.
    const passwords = newRows.map((row) => row.password || generateStudentPassword(row.admissionDate));
    const imported = await db.transaction(async (tx) => {
      const studentEntries = newRows.map((row, index) => {
        const credentials = hashStudentPassword(passwords[index]);
        return { id: randomUUID(), campusId: identity.campus!.id, admissionNumber: row.admissionNumber, username: row.username || null, passwordSalt: credentials.salt, passwordHash: credentials.hash, credentialsUpdatedAt: new Date(), firstName: row.firstName, middleName: row.middleName || null, lastName: row.lastName, dateOfBirth: row.dateOfBirth, gender: row.gender, address: row.address || null, emergencyInformation: row.emergencyInformation || null, admissionDate: row.admissionDate, previousSchool: row.previousSchool || null, classArmId: row.classArmId || null };
      });
      const guardianEntries = newRows.map((row) => ({ id: randomUUID(), fullName: row.guardianName, phone: row.guardianPhone, email: row.guardianEmail, address: row.guardianAddress || row.address || null }));
      await tx.insert(students).values(studentEntries);
      await tx.insert(guardians).values(guardianEntries);
      await tx.insert(studentGuardians).values(studentEntries.map((student, index) => ({ studentId: student.id, guardianId: guardianEntries[index].id, relationship: newRows[index].relationship, primaryContact: true, receivesNotifications: true })));
      await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: identity.campus!.id, action: "students_bulk_imported", entityType: "student_import", metadata: { imported: studentEntries.length, skipped, admissionNumbers: studentEntries.map((student) => student.admissionNumber) } });
      return studentEntries.map(({ id, admissionNumber }) => ({ id, admissionNumber }));
    });
    // Rows were inserted in newRows order, so the passwords line up by index.
    for (const [index, entry] of imported.entries()) await remember(entry.id, passwords[index]);
    const credentials = imported.map((entry, index) => ({ admissionNumber: entry.admissionNumber, password: passwords[index] }));
    return NextResponse.json({ ok: true, created: imported.length, skipped, credentials, message: `${imported.length} student records and guardian links imported; ${skipped} duplicate admission numbers skipped.` }, { status: 201 });
  } catch (error) {
    if (isDuplicate(error)) return NextResponse.json({ error: "A duplicate admission number appeared during import. No batch records were changed; review the CSV and retry." }, { status: 409 });
    console.error("Bulk student import failed", error);
    return NextResponse.json({ error: "Student batch could not be committed." }, { status: 503 });
  }
}
