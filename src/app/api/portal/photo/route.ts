import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, staff, students } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";
import { isUuid } from "@/lib/admin-guard";
import { MAX_IMAGE_BYTES, uploadImage } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const managers = ["super_admin", "head_of_campus", "campus_admin"];

async function authorize(campusSlug: string) {
  const identity = await getPortalIdentity({ campusSlug });
  if (!identity || identity.profile.forcePasswordChange || !identity.campus || !managers.includes(identity.role)) return null;
  return identity;
}

/** Form fields: kind (student|staff), id, file. Replaces the person's photograph for the signed-in campus only. */
export async function POST(request: NextRequest) {
  const identity = await authorize(request.nextUrl.searchParams.get("campus") ?? "");
  if (!identity) return NextResponse.json({ error: "Authorised campus administrator access is required." }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES + 200_000) return NextResponse.json({ error: "Photos must be 4 MB or smaller." }, { status: 413 });
  let form: FormData;
  try { form = await request.formData(); } catch { return NextResponse.json({ error: "Upload a valid photo." }, { status: 400 }); }
  const kind = String(form.get("kind") ?? "");
  const id = form.get("id");
  if ((kind !== "student" && kind !== "staff") || !isUuid(id)) return NextResponse.json({ error: "Choose a valid student or staff record." }, { status: 422 });
  const campusId = identity.campus!.id;

  // Confirm the record belongs to THIS campus before touching storage.
  const [owner] = kind === "student"
    ? await db.select({ id: students.id }).from(students).where(and(eq(students.id, id), eq(students.campusId, campusId))).limit(1)
    : await db.select({ id: staff.id }).from(staff).where(and(eq(staff.id, id), eq(staff.campusId, campusId))).limit(1);
  if (!owner) return NextResponse.json({ error: "That record was not found in this campus." }, { status: 404 });

  const result = await uploadImage(form.get("file"), `${kind}s/${campusId}`);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  if (kind === "student") await db.update(students).set({ photographUrl: result.url }).where(and(eq(students.id, id), eq(students.campusId, campusId)));
  else await db.update(staff).set({ photographUrl: result.url }).where(and(eq(staff.id, id), eq(staff.campusId, campusId)));
  await db.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId, action: `${kind}_photo_updated`, entityType: kind, entityId: id, metadata: {} });
  return NextResponse.json({ ok: true, url: result.url });
}

export async function DELETE(request: NextRequest) {
  const identity = await authorize(request.nextUrl.searchParams.get("campus") ?? "");
  if (!identity) return NextResponse.json({ error: "Authorised campus administrator access is required." }, { status: 403 });
  const kind = request.nextUrl.searchParams.get("kind");
  const id = request.nextUrl.searchParams.get("id");
  if ((kind !== "student" && kind !== "staff") || !isUuid(id)) return NextResponse.json({ error: "Choose a valid student or staff record." }, { status: 422 });
  const campusId = identity.campus!.id;
  const updated = kind === "student"
    ? await db.update(students).set({ photographUrl: null }).where(and(eq(students.id, id), eq(students.campusId, campusId))).returning({ id: students.id })
    : await db.update(staff).set({ photographUrl: null }).where(and(eq(staff.id, id), eq(staff.campusId, campusId))).returning({ id: staff.id });
  if (!updated.length) return NextResponse.json({ error: "That record was not found in this campus." }, { status: 404 });
  await db.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId, action: `${kind}_photo_removed`, entityType: kind, entityId: id, metadata: {} });
  return NextResponse.json({ ok: true });
}
