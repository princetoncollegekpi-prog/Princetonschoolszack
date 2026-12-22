import { remember, reveal } from "@/lib/password-vault";
import { randomInt } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { auditLogs, classArms, schoolClasses, staff, students, classTeachers } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";
import { hashStudentPassword } from "@/lib/student-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function authorize(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("campus") ?? "";
  const identity = await getPortalIdentity({ campusSlug: slug });
  if (!identity?.campus || identity.profile.forcePasswordChange) return null;
  if (identity.role === "super_admin" || identity.role === "head_of_campus" || identity.role === "campus_admin") return { identity, classArmIds: null as string[] | null };
  if (identity.role !== "teacher") return null;
  const [teacher] = await db.select({ id: staff.id }).from(staff).where(and(eq(staff.profileId, identity.profile.id), eq(staff.campusId, identity.campus.id), eq(staff.active, true))).limit(1);
  if (!teacher) return null;
  const own = await db.select({ classArmId: classTeachers.classArmId }).from(classTeachers).where(eq(classTeachers.staffId, teacher.id));
  return { identity, classArmIds: own.map((row) => row.classArmId) };
}

async function uniqueUsername(firstName: string) {
  const base = firstName.toLowerCase().replace(/[^a-z]/g, "").slice(0, 4) || "stu";
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const username = `${base}${randomInt(100, 1000)}`;
    const [existing] = await db.select({ id: students.id }).from(students).where(eq(students.username, username)).limit(1);
    if (!existing) return username;
  }
  return `${base}${Date.now().toString().slice(-6)}`;
}

function numericPassword() {
  return String(randomInt(1_000_000, 10_000_000));
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request);
  if (!auth) return NextResponse.json({ error: "Authorised class teacher or campus administrator access is required." }, { status: 403 });
  let body: { classArmId?: unknown; studentIds?: unknown; reset?: unknown; password?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Submit valid credential options." }, { status: 400 }); }
  const classArmId = typeof body.classArmId === "string" && /^[0-9a-f-]{36}$/i.test(body.classArmId) ? body.classArmId : null;
  const studentIds = Array.isArray(body.studentIds) ? body.studentIds.filter((id): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)).slice(0, 5000) : [];
  const reset = body.reset === true;
  const fixedPassword = !auth.classArmIds && typeof body.password === "string" && body.password && body.password.length <= 128 ? body.password : null;

  if (auth.classArmIds && (!classArmId || !auth.classArmIds.includes(classArmId))) return NextResponse.json({ error: "Teachers can prepare slips only for their assigned class arms." }, { status: 403 });
  if (classArmId) {
    const [arm] = await db.select({ id: classArms.id }).from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id)).where(and(eq(classArms.id, classArmId), eq(schoolClasses.campusId, auth.identity.campus!.id))).limit(1);
    if (!arm) return NextResponse.json({ error: "Class not found in this campus." }, { status: 404 });
  }

  const conditions = [eq(students.campusId, auth.identity.campus!.id), eq(students.status, "active")];
  if (classArmId) conditions.push(eq(students.classArmId, classArmId));
  if (studentIds.length) conditions.push(inArray(students.id, studentIds));
  const rows = await db.select().from(students).where(and(...conditions));
  if (!rows.length) return NextResponse.json({ error: "No students match this class or selection." }, { status: 404 });

  const credentials: { studentId: string; fullName: string; admissionNumber: string; username: string; password: string | null; generated: boolean }[] = [];
  const fresh: [string, string][] = [];
  await db.transaction(async (tx) => {
    for (const student of rows) {
      let username = student.username;
      if (!username) { username = await uniqueUsername(student.firstName); await tx.update(students).set({ username }).where(eq(students.id, student.id)); }
      const hasPassword = Boolean(student.passwordHash && student.passwordSalt);
      if (hasPassword && !reset) {
        credentials.push({ studentId: student.id, fullName: `${student.firstName} ${student.lastName}`, admissionNumber: student.admissionNumber, username, password: reveal((await tx.execute(sql`select secret from password_vault where subject_id = ${student.id}::uuid`)).rows[0]?.secret as string | undefined), generated: false });
        continue;
      }
      const password = fixedPassword ?? numericPassword();
      const { salt, hash } = hashStudentPassword(password);
      await tx.update(students).set({ passwordSalt: salt, passwordHash: hash, portalEnabled: true, credentialsUpdatedAt: new Date() }).where(eq(students.id, student.id));
      credentials.push({ studentId: student.id, fullName: `${student.firstName} ${[student.middleName, student.lastName].filter(Boolean).join(" ")}`, admissionNumber: student.admissionNumber, username, password, generated: true });
      fresh.push([student.id, password]);
    }
    await tx.insert(auditLogs).values({ actorProfileId: auth.identity.profile.id, campusId: auth.identity.campus!.id, action: reset ? "student_credentials_reset" : "student_credentials_prepared", entityType: "student_credential_batch", metadata: { count: credentials.length, classArmId, reset, fixedPassword: Boolean(fixedPassword) } });
  });

  for (const [id, password] of fresh) await remember(id, password);
  return NextResponse.json({ ok: true, credentials, notice: "Newly generated passwords are shown only in this response. Print the slips now; stored passwords are hashed." });
}
