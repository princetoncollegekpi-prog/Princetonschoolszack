import { NextRequest, NextResponse } from "next/server";
import { supabaseAuthConfig } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

function canonicalOrigin(request: NextRequest) {
  const configured = process.env.APP_URL?.trim();
  const vercelOrigin = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "";
  const fallback = process.env.NODE_ENV !== "production" ? request.nextUrl.origin : "";
  const candidate = configured || vercelOrigin || fallback;
  try {
    const parsed = new URL(candidate);
    if (parsed.username || parsed.password || (process.env.NODE_ENV === "production" && parsed.protocol !== "https:")) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const config = supabaseAuthConfig();
  const origin = canonicalOrigin(request);
  if (!config || !origin) return NextResponse.json({ error: "Password recovery is not configured yet." }, { status: 503 });
  let body: { email?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || email.length > 254 || !/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 422 });

  const redirectTo = new URL("/portal/reset-password", origin).toString();
  try {
    const response = await fetch(`${config.url}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
      method: "POST",
      headers: { apikey: config.anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) console.error("Supabase recovery request returned", response.status);
  } catch {
    console.error("Supabase recovery request could not reach Auth");
  }

  // Keep the response identical whether or not this address has a school account.
  return NextResponse.json({ ok: true, message: "If an account matches that email, recovery instructions will be sent." });
}
