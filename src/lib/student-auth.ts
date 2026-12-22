import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { campuses, schoolSessions, students } from "@/db/schema";

export const STUDENT_SESSION_COOKIE = "princeton_student_session";
const SESSION_DAYS = 7;

/** Seven digits, e.g. 2024027: the admission year followed by three random digits. */
export function generateStudentPassword(admissionDate?: string | null) {
  const year = /^\d{4}/.exec(admissionDate ?? "")?.[0] ?? String(new Date().getFullYear());
  return `${year}${String(randomInt(0, 1000)).padStart(3, "0")}`;
}

export function hashStudentPassword(password: string, salt = randomBytes(16).toString("hex")) {
  const hash = scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

export function verifyStudentPassword(password: string, salt: string | null, expectedHash: string | null) {
  if (!salt || !expectedHash) return false;
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function createStudentSession(studentId: string) {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const [student] = await db.select({ id: students.id, campusId: students.campusId }).from(students).where(eq(students.id, studentId)).limit(1);
  if (!student) throw new Error("Student not found");
  await db.insert(schoolSessions).values({ tokenHash, studentId, campusId: student.campusId, role: "student", expiresAt });
  const store = await cookies();
  store.set(STUDENT_SESSION_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 24 * 60 * 60 });
}

export async function getStudentSession() {
  const store = await cookies();
  const token = store.get(STUDENT_SESSION_COOKIE)?.value;
  if (!token) return null;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const [session] = await db.select().from(schoolSessions).where(and(eq(schoolSessions.tokenHash, tokenHash), gt(schoolSessions.expiresAt, new Date()))).limit(1);
  if (!session?.studentId) return null;
  const [student] = await db.select({
    id: students.id,
    campusId: students.campusId,
    admissionNumber: students.admissionNumber,
    username: students.username,
    firstName: students.firstName,
    middleName: students.middleName,
    lastName: students.lastName,
    photographUrl: students.photographUrl,
    classArmId: students.classArmId,
    status: students.status,
    portalEnabled: students.portalEnabled,
    campusName: campuses.name,
    campusSlug: campuses.slug,
  }).from(students).innerJoin(campuses, eq(students.campusId, campuses.id)).where(eq(students.id, session.studentId)).limit(1);
  if (!student || student.status !== "active" || !student.portalEnabled) return null;
  return { ...session, student };
}

export async function destroyStudentSession() {
  const store = await cookies();
  const token = store.get(STUDENT_SESSION_COOKIE)?.value;
  if (token) {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await db.delete(schoolSessions).where(eq(schoolSessions.tokenHash, tokenHash)).catch(() => undefined);
  }
  store.set(STUDENT_SESSION_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
}
