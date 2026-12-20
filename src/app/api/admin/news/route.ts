import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { announcements, auditLogs, campuses, schoolEvents } from "@/db/schema";
import { isUuid, requireSuperAdmin, text } from "@/lib/admin-guard";
import { cleanImageUrl } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const denied = () => NextResponse.json({ error: "Super Admin access is required." }, { status: 403 });
const bad = (error: string, status = 422) => NextResponse.json({ error }, { status });
const kinds = ["announcement", "event"] as const;
type Kind = (typeof kinds)[number];

async function campusIdFrom(value: unknown) {
  if (value === undefined || value === null || value === "") return { ok: true as const, id: null };
  if (!isUuid(value)) return { ok: false as const };
  const [campus] = await db.select({ id: campuses.id }).from(campuses).where(eq(campuses.id, value)).limit(1);
  return campus ? { ok: true as const, id: campus.id } : { ok: false as const };
}

export async function GET() {
  if (!(await requireSuperAdmin())) return denied();
  const [notices, events] = await Promise.all([
    db.select().from(announcements).orderBy(desc(announcements.createdAt)).limit(100),
    db.select().from(schoolEvents).orderBy(desc(schoolEvents.startsAt)).limit(100),
  ]);
  return NextResponse.json({ announcements: notices, events });
}

export async function POST(request: NextRequest) {
  const identity = await requireSuperAdmin();
  if (!identity) return denied();
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return bad("Submit valid news details.", 400); }
  if (!kinds.includes(body.kind as Kind)) return bad("Choose whether this is an announcement or an event.");
  const campus = await campusIdFrom(body.campusId);
  if (!campus.ok) return bad("Choose a valid campus, or leave it as the whole school.");
  const title = text(body.title, 180);
  if (title.length < 3) return bad("Enter a title of at least 3 characters.");
  const published = body.published === true;

  if (body.kind === "announcement") {
    const content = text(body.body, 8000);
    if (content.length < 3) return bad("Write the announcement text.");
    const [row] = await db.insert(announcements).values({ campusId: campus.id, title, body: content, imageUrl: cleanImageUrl(body.imageUrl) || null, audience: "all", published, publishedAt: published ? new Date() : null, createdBy: identity.profile.id }).returning();
    await db.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: campus.id, action: "announcement_created", entityType: "announcement", entityId: row.id, metadata: { title, published } });
    return NextResponse.json({ ok: true, announcement: row }, { status: 201 });
  }
  const startsAt = new Date(String(body.startsAt ?? ""));
  if (Number.isNaN(startsAt.getTime())) return bad("Choose a valid event date and time.");
  const [row] = await db.insert(schoolEvents).values({ campusId: campus.id, title, summary: text(body.summary, 2000), imageUrl: cleanImageUrl(body.imageUrl) || null, startsAt, location: text(body.location, 180) || null, published, createdBy: identity.profile.id }).returning();
  await db.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: campus.id, action: "event_created", entityType: "school_event", entityId: row.id, metadata: { title, published } });
  return NextResponse.json({ ok: true, event: row }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const identity = await requireSuperAdmin();
  if (!identity) return denied();
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return bad("Submit valid news details.", 400); }
  if (!isUuid(body.id) || !kinds.includes(body.kind as Kind)) return bad("Choose a valid item.");
  const campus = body.campusId === undefined ? null : await campusIdFrom(body.campusId);
  if (campus && !campus.ok) return bad("Choose a valid campus.");

  if (body.kind === "announcement") {
    const [current] = await db.select().from(announcements).where(eq(announcements.id, body.id)).limit(1);
    if (!current) return bad("Announcement not found.", 404);
    const updates: Partial<typeof announcements.$inferInsert> = {};
    if (body.title !== undefined) { const title = text(body.title, 180); if (title.length < 3) return bad("Enter a title of at least 3 characters."); updates.title = title; }
    if (body.body !== undefined) { const content = text(body.body, 8000); if (content.length < 3) return bad("Write the announcement text."); updates.body = content; }
    if (campus) updates.campusId = campus.id;
    if (body.imageUrl !== undefined) updates.imageUrl = cleanImageUrl(body.imageUrl) || null;
    if (body.published !== undefined) { if (typeof body.published !== "boolean") return bad("Published must be true or false."); updates.published = body.published; if (body.published && !current.publishedAt) updates.publishedAt = new Date(); }
    if (!Object.keys(updates).length) return bad("There is nothing to update.", 400);
    const [row] = await db.update(announcements).set(updates).where(eq(announcements.id, body.id)).returning();
    await db.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: row.campusId, action: "announcement_updated", entityType: "announcement", entityId: row.id, metadata: { fields: Object.keys(updates) } });
    return NextResponse.json({ ok: true, announcement: row });
  }
  const updates: Partial<typeof schoolEvents.$inferInsert> = {};
  if (body.title !== undefined) { const title = text(body.title, 180); if (title.length < 3) return bad("Enter a title of at least 3 characters."); updates.title = title; }
  if (body.summary !== undefined) updates.summary = text(body.summary, 2000);
  if (body.location !== undefined) updates.location = text(body.location, 180) || null;
  if (body.startsAt !== undefined) { const startsAt = new Date(String(body.startsAt)); if (Number.isNaN(startsAt.getTime())) return bad("Choose a valid event date and time."); updates.startsAt = startsAt; }
  if (campus) updates.campusId = campus.id;
  if (body.imageUrl !== undefined) updates.imageUrl = cleanImageUrl(body.imageUrl) || null;
  if (body.published !== undefined) { if (typeof body.published !== "boolean") return bad("Published must be true or false."); updates.published = body.published; }
  if (!Object.keys(updates).length) return bad("There is nothing to update.", 400);
  const [row] = await db.update(schoolEvents).set(updates).where(eq(schoolEvents.id, body.id)).returning();
  if (!row) return bad("Event not found.", 404);
  await db.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: row.campusId, action: "event_updated", entityType: "school_event", entityId: row.id, metadata: { fields: Object.keys(updates) } });
  return NextResponse.json({ ok: true, event: row });
}

export async function DELETE(request: NextRequest) {
  const identity = await requireSuperAdmin();
  if (!identity) return denied();
  const id = request.nextUrl.searchParams.get("id");
  const kind = request.nextUrl.searchParams.get("kind");
  if (!isUuid(id) || !kinds.includes(kind as Kind)) return bad("Choose a valid item.");
  const table = kind === "announcement" ? announcements : schoolEvents;
  const [removed] = await db.delete(table).where(eq(table.id, id)).returning({ id: table.id });
  if (!removed) return bad("Item not found.", 404);
  await db.insert(auditLogs).values({ actorProfileId: identity.profile.id, action: `${kind}_deleted`, entityType: kind === "announcement" ? "announcement" : "school_event", entityId: id, metadata: {} });
  return NextResponse.json({ ok: true });
}
