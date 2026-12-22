import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { campusMemberships, campuses, profiles, students } from "@/db/schema";
import { ACCESS_COOKIE, isRole, REFRESH_COOKIE, supabaseAuthConfig } from "@/lib/portal-auth";
import { isReservedCampusSlug, postLoginRedirect } from "@/lib/portal-routes";
import { clearAttempts, tooManyAttempts } from "@/lib/login-limit";
import { createStudentSession, verifyStudentPassword } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: { email?: unknown; password?: unknown; campus?: unknown; role?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Please submit a valid sign-in form." }, { status: 400 });
  }

  const identifier = typeof body.email === "string" ? body.email.trim() : "";
  const email = identifier.toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  const campusSlug = typeof body.campus === "string" ? body.campus.trim() : "";
  const role = body.role;
  if (!identifier || identifier.length > 254 || !password || password.length > 256 || !isRole(role)) {
    return NextResponse.json({ error: "Enter a valid admission number or email, password, campus and account type." }, { status: 400 });
  }
  if (role !== "student" && !identifier.includes("@")) {
    return NextResponse.json({ error: "Staff and parent sign-in requires the email address assigned by the school." }, { status: 400 });
  }
  if (role !== "super_admin" && (!/^[a-z0-9-]{2,80}$/.test(campusSlug) || isReservedCampusSlug(campusSlug))) {
    return NextResponse.json({ error: "Choose a valid campus." }, { status: 400 });
  }

  // Admission numbers repeat across campuses, so students are limited per campus.
  const limitKey = role === "student" ? `${role}:${campusSlug}:${email}` : `${role}:${email}`;
  if (await tooManyAttempts(limitKey)) return NextResponse.json({ error: "Too many sign-in attempts. Wait 15 minutes and try again." }, { status: 429 });

  if (role === "student") {
    const [campus] = await db.select().from(campuses).where(eq(campuses.slug, campusSlug)).limit(1);
    const [student] = campus ? await db.select().from(students).where(and(eq(students.campusId, campus.id), eq(students.admissionNumber, identifier.toUpperCase()))).limit(1) : [];
    if (!campus || !student || !student.portalEnabled || student.status !== "active" || !verifyStudentPassword(password, student.passwordSalt, student.passwordHash)) {
      return NextResponse.json({ error: "Admission number or password could not be verified. Check your login slip." }, { status: 401 });
    }
    await createStudentSession(student.id);
    await clearAttempts(limitKey);
    return NextResponse.json({ ok: true, redirectTo: "/portal/student", campusName: campus.name });
  }

  const config = supabaseAuthConfig();
  if (!config) return NextResponse.json({ error: "Portal sign-in is not configured yet. Please contact the school office." }, { status: 503 });

  try {
    const response = await fetch(`${config.url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: config.anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return NextResponse.json({ error: "Those sign-in details could not be verified." }, { status: 401 });

    const session = (await response.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      user?: { id?: string; email?: string };
    };
    const authUserId = session.user?.id;
    if (!authUserId || !session.access_token || !session.refresh_token) {
      return NextResponse.json({ error: "The authentication provider returned an incomplete session." }, { status: 502 });
    }

    const [profile] = await db
      .select()
      .from(profiles)
      .where(and(eq(profiles.authUserId, authUserId), eq(profiles.active, true)))
      .limit(1);
    if (!profile) return NextResponse.json({ error: "This account has not been assigned a school role. Contact the school administrator." }, { status: 403 });

    let campusName: string | null = null;
    if (role === "super_admin") {
      if (profile.systemRole !== "super_admin") return NextResponse.json({ error: "This account is not authorised for central administration." }, { status: 403 });
    } else {
      const [campus] = await db.select().from(campuses).where(and(eq(campuses.slug, campusSlug), eq(campuses.active, true))).limit(1);
      if (!campus) return NextResponse.json({ error: "That campus is not currently available." }, { status: 404 });
      const [membership] = await db
        .select({ id: campusMemberships.id })
        .from(campusMemberships)
        .where(and(eq(campusMemberships.profileId, profile.id), eq(campusMemberships.campusId, campus.id), eq(campusMemberships.role, role), eq(campusMemberships.active, true)))
        .limit(1);
      if (!membership) return NextResponse.json({ error: "Your account is not assigned to this campus and role." }, { status: 403 });
      campusName = campus.name;
    }

    await clearAttempts(limitKey);
    const secure = process.env.NODE_ENV === "production";
    const responseBody = NextResponse.json({
      ok: true,
      // The Super Admin is never tied to a campus slug, so "campus" from the request is ignored for that role.
      redirectTo: postLoginRedirect({ role, campusSlug, forcePasswordChange: profile.forcePasswordChange }),
      campusName,
    });
    responseBody.cookies.set(ACCESS_COOKIE, session.access_token, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: Math.max(session.expires_in ?? 3600, 60) });
    responseBody.cookies.set(REFRESH_COOKIE, session.refresh_token, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
    return responseBody;
  } catch {
    return NextResponse.json({ error: "Sign-in is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
