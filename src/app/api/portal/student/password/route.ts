import { createHash } from "node:crypto";
import { and, eq, ne } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { schoolSessions, students } from "@/db/schema";
import { clearAttempts, tooManyAttempts } from "@/lib/login-limit";
import { remember } from "@/lib/password-vault";
import { getStudentSession, hashStudentPassword, STUDENT_SESSION_COOKIE, verifyStudentPassword } from "@/lib/student-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Optional password change by a signed-in student. */
export async function POST(request: NextRequest) {
  const fail = (error: string, status = 422) => NextResponse.json({ error }, { status });
  const session = await getStudentSession();
  if (!session) return fail("Please sign in again.", 401);
  const body = await request.json().catch(() => null) as { current?: unknown; password?: unknown } | null;
  const current = typeof body?.current === "string" ? body.current : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!current || current.length > 256 || password.length < 6 || password.length > 128) return fail("Enter your current password and a new one of at least 6 characters.");

  const id = session.student.id;
  const limitKey = `student-password:${id}`;
  if (await tooManyAttempts(limitKey)) return fail("Too many attempts. Wait 15 minutes and try again.", 429);
  const [student] = await db.select({ salt: students.passwordSalt, hash: students.passwordHash }).from(students).where(eq(students.id, id)).limit(1);
  if (!student || !verifyStudentPassword(current, student.salt, student.hash)) return fail("Your current password is not correct.", 403);

  const { salt, hash } = hashStudentPassword(password);
  await db.update(students).set({ passwordSalt: salt, passwordHash: hash, credentialsUpdatedAt: new Date() }).where(eq(students.id, id));
  // Sign out every other device.
  const token = request.cookies.get(STUDENT_SESSION_COOKIE)?.value ?? "";
  await db.delete(schoolSessions).where(and(eq(schoolSessions.studentId, id), ne(schoolSessions.tokenHash, createHash("sha256").update(token).digest("hex"))));
  await remember(id, password);
  await clearAttempts(limitKey);
  return NextResponse.json({ ok: true });
}
