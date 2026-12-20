import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { ACCESS_COOKIE, getSupabaseUser, supabaseAuthConfig } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const config = supabaseAuthConfig();
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  if (!config || !accessToken) return NextResponse.json({ error: "Please sign in again before changing your password." }, { status: 401 });
  let body: { password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Submit a valid password." }, { status: 400 });
  }
  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < 12 || password.length > 256) return NextResponse.json({ error: "Use a password between 12 and 256 characters." }, { status: 422 });

  const authUser = await getSupabaseUser(accessToken);
  if (!authUser?.id) return NextResponse.json({ error: "Your session has expired. Please sign in again." }, { status: 401 });
  try {
    const response = await fetch(`${config.url}/auth/v1/user`, {
      method: "PUT",
      headers: { apikey: config.anonKey, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return NextResponse.json({ error: "The password could not be updated. Check that it meets your school’s security policy." }, { status: 400 });
    await db.update(profiles).set({ forcePasswordChange: false, updatedAt: new Date() }).where(eq(profiles.authUserId, authUser.id));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Password service is temporarily unavailable." }, { status: 503 });
  }
}
