import { NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE, supabaseAuthConfig } from "@/lib/portal-auth";

function expiring(token?: string) {
  if (!token) return true;
  try { return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).exp * 1000 < Date.now() + 60_000; }
  catch { return true; }
}

/** Renews the staff session so nobody is signed out half way through their work. */
export async function proxy(request: NextRequest) {
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  const config = supabaseAuthConfig();
  if (!refresh || !config || !expiring(request.cookies.get(ACCESS_COOKIE)?.value)) return NextResponse.next();
  const result = await fetch(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST", headers: { apikey: config.anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refresh }), signal: AbortSignal.timeout(8_000),
  }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!result?.access_token || !result.refresh_token) return NextResponse.next();
  request.cookies.set(ACCESS_COOKIE, result.access_token);
  const response = NextResponse.next({ request });
  const base = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };
  response.cookies.set(ACCESS_COOKIE, result.access_token, { ...base, maxAge: result.expires_in ?? 3600 });
  response.cookies.set(REFRESH_COOKIE, result.refresh_token, { ...base, maxAge: 60 * 60 * 24 * 30 });
  return response;
}

export const config = { matcher: ["/portal/:path*", "/api/portal/:path*", "/api/admin/:path*", "/api/cbt/:path*"] };
