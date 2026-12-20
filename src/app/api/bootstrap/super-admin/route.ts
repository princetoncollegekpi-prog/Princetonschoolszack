import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, profiles } from "@/db/schema";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function isValidBootstrapSecret(request: NextRequest) {
  const expected = process.env.SUPER_ADMIN_BOOTSTRAP_SECRET;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!expected || !supplied) return false;
  const left = Buffer.from(expected);
  const right = Buffer.from(supplied);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function POST(request: NextRequest) {
  if (!process.env.SUPER_ADMIN_BOOTSTRAP_SECRET) return NextResponse.json({ error: "The one-time bootstrap is disabled." }, { status: 404 });
  if (!isValidBootstrapSecret(request)) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_INITIAL_PASSWORD;
  if (!url || !serviceRoleKey || !email || !password || !/^\S+@\S+\.\S+$/.test(email) || password.length < 12) {
    return NextResponse.json({ error: "Bootstrap environment variables are missing or do not meet policy." }, { status: 503 });
  }

  const [existing] = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.systemRole, "super_admin")).limit(1);
  if (existing) return NextResponse.json({ error: "A Super Admin already exists; the bootstrap cannot create another." }, { status: 409 });

  try {
    const authResponse = await fetch(`${url}/auth/v1/admin/users`, {
      method: "POST",
      headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: "Princeton Schools Administrator" } }),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    const result = (await authResponse.json().catch(() => null)) as { id?: string } | null;
    if (!authResponse.ok || !result?.id) return NextResponse.json({ error: "Supabase Auth could not create the configured administrator." }, { status: 502 });

    try {
      await db.transaction(async (tx) => {
        const [profile] = await tx
          .insert(profiles)
          .values({ authUserId: result.id!, email, fullName: "Princeton Schools Administrator", systemRole: "super_admin", forcePasswordChange: true })
          .returning({ id: profiles.id });
        await tx.insert(auditLogs).values({ actorProfileId: profile.id, action: "super_admin_bootstrap", entityType: "profile", entityId: profile.id, metadata: { email } });
      });
    } catch (error) {
      await fetch(`${url}/auth/v1/admin/users/${result.id}`, {
        method: "DELETE",
        headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
        cache: "no-store",
      }).catch(() => undefined);
      throw error;
    }

    return NextResponse.json({ ok: true, message: "Super Admin created. Sign in and change the initial password immediately." }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "The secure bootstrap could not be completed." }, { status: 503 });
  }
}
