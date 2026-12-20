import { NextRequest, NextResponse } from "next/server";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, websiteContent } from "@/db/schema";
import { requireSuperAdmin } from "@/lib/admin-guard";
import { CONTENT_KEYS, normalizeContent, type ContentKey } from "@/lib/site-content";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const identity = await requireSuperAdmin();
  if (!identity) return NextResponse.json({ error: "Super Admin access is required." }, { status: 403 });
  const rows = await db.select({ key: websiteContent.key, value: websiteContent.value }).from(websiteContent).where(inArray(websiteContent.key, [...CONTENT_KEYS]));
  const content = Object.fromEntries(CONTENT_KEYS.map((key) => [key, normalizeContent(key, rows.find((row) => row.key === key)?.value)]));
  return NextResponse.json({ content });
}

/** Body: { key, value }. The value is always re-validated on the server; the browser is never trusted. */
export async function PUT(request: NextRequest) {
  const identity = await requireSuperAdmin();
  if (!identity) return NextResponse.json({ error: "Super Admin access is required." }, { status: 403 });
  let body: { key?: unknown; value?: unknown };
  try { if (Number(request.headers.get("content-length") ?? 0) > 60_000) return NextResponse.json({ error: "That update is too large." }, { status: 413 }); body = await request.json(); }
  catch { return NextResponse.json({ error: "Submit valid website content." }, { status: 400 }); }
  if (typeof body.key !== "string" || !CONTENT_KEYS.includes(body.key as ContentKey)) return NextResponse.json({ error: "Unknown website content section." }, { status: 422 });
  const key = body.key as ContentKey;
  const value = normalizeContent(key, body.value);
  try {
    await db.transaction(async (tx) => {
      await tx.insert(websiteContent).values({ key, value, updatedBy: identity.profile.id }).onConflictDoUpdate({ target: websiteContent.key, set: { value, updatedBy: identity.profile.id, updatedAt: new Date() } });
      await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, action: "website_content_updated", entityType: "website_content", entityId: key, metadata: { key } });
    });
    return NextResponse.json({ ok: true, key, value });
  } catch (error) {
    console.error("Website content save failed", error);
    return NextResponse.json({ error: "Website content could not be saved." }, { status: 503 });
  }
}
