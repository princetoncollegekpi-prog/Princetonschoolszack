import { NextRequest, NextResponse } from "next/server";
import { asc, eq, max } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, websiteSlides } from "@/db/schema";
import { isUuid, requireSuperAdmin, text } from "@/lib/admin-guard";
import { cleanImageUrl } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const denied = () => NextResponse.json({ error: "Super Admin access is required." }, { status: 403 });
const bad = (error: string, status = 422) => NextResponse.json({ error }, { status });

async function readBody(request: NextRequest) {
  try { return (await request.json()) as Record<string, unknown>; } catch { return null; }
}

export async function GET() {
  if (!(await requireSuperAdmin())) return denied();
  const slides = await db.select().from(websiteSlides).orderBy(asc(websiteSlides.sortOrder), asc(websiteSlides.createdAt));
  return NextResponse.json({ slides });
}

export async function POST(request: NextRequest) {
  const identity = await requireSuperAdmin();
  if (!identity) return denied();
  const body = await readBody(request);
  if (!body) return bad("Submit a valid slide.", 400);
  const imageUrl = cleanImageUrl(body.imageUrl);
  const headline = text(body.headline, 200);
  const altText = text(body.altText, 180) || headline;
  if (!imageUrl) return bad("Upload an image (or paste an https image link) for this slide.");
  if (headline.length < 3) return bad("Enter a headline of at least 3 characters.");
  const [last] = await db.select({ value: max(websiteSlides.sortOrder) }).from(websiteSlides);
  const [slide] = await db.insert(websiteSlides).values({ imageUrl, altText, eyebrow: text(body.eyebrow, 80) || null, headline, caption: text(body.caption, 400) || null, sortOrder: (last?.value ?? 0) + 1, active: body.active !== false, updatedBy: identity.profile.id }).returning();
  await db.insert(auditLogs).values({ actorProfileId: identity.profile.id, action: "website_slide_created", entityType: "website_slide", entityId: slide.id, metadata: { headline } });
  return NextResponse.json({ ok: true, slide }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const identity = await requireSuperAdmin();
  if (!identity) return denied();
  const body = await readBody(request);
  if (!body || !isUuid(body.id)) return bad("Choose a valid slide.");
  const updates: Partial<typeof websiteSlides.$inferInsert> = { updatedBy: identity.profile.id };
  if (body.imageUrl !== undefined) { const url = cleanImageUrl(body.imageUrl); if (!url) return bad("Use an https image link or upload a new image."); updates.imageUrl = url; }
  if (body.headline !== undefined) { const headline = text(body.headline, 200); if (headline.length < 3) return bad("Enter a headline of at least 3 characters."); updates.headline = headline; }
  if (body.altText !== undefined) updates.altText = text(body.altText, 180) || "School photograph";
  if (body.eyebrow !== undefined) updates.eyebrow = text(body.eyebrow, 80) || null;
  if (body.caption !== undefined) updates.caption = text(body.caption, 400) || null;
  if (body.active !== undefined) { if (typeof body.active !== "boolean") return bad("Active must be true or false."); updates.active = body.active; }
  if (body.sortOrder !== undefined) { if (!Number.isInteger(body.sortOrder)) return bad("Invalid slide order."); updates.sortOrder = body.sortOrder as number; }
  const [slide] = await db.update(websiteSlides).set(updates).where(eq(websiteSlides.id, body.id)).returning();
  if (!slide) return bad("Slide not found.", 404);
  await db.insert(auditLogs).values({ actorProfileId: identity.profile.id, action: "website_slide_updated", entityType: "website_slide", entityId: slide.id, metadata: { fields: Object.keys(updates).filter((field) => field !== "updatedBy") } });
  return NextResponse.json({ ok: true, slide });
}

export async function DELETE(request: NextRequest) {
  const identity = await requireSuperAdmin();
  if (!identity) return denied();
  const id = request.nextUrl.searchParams.get("id");
  if (!isUuid(id)) return bad("Choose a valid slide.");
  const [removed] = await db.delete(websiteSlides).where(eq(websiteSlides.id, id)).returning({ id: websiteSlides.id });
  if (!removed) return bad("Slide not found.", 404);
  await db.insert(auditLogs).values({ actorProfileId: identity.profile.id, action: "website_slide_deleted", entityType: "website_slide", entityId: id, metadata: {} });
  return NextResponse.json({ ok: true });
}
