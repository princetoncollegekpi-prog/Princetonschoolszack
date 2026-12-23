import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { auditLogs, staff } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";
import { PHOTO_BUCKET, readPrivatePhoto, saveAccountPhoto, uploadImage } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The signed-in person's own photo. Nobody can name another account here. */
async function me(request: NextRequest) {
  const identity = await getPortalIdentity({ campusSlug: request.nextUrl.searchParams.get("campus") ?? "" });
  if (!identity || identity.profile.forcePasswordChange) return null;
  const [record] = identity.campus
    ? await db.select({ id: staff.id, photo: staff.photographUrl }).from(staff).where(and(eq(staff.profileId, identity.profile.id), eq(staff.campusId, identity.campus.id))).limit(1)
    : [];
  return { identity, record };
}

export async function GET(request: NextRequest) {
  const found = await me(request);
  if (!found) return new NextResponse(null, { status: 401 });
  const { identity, record } = found;
  // Staff keep one photo: the one on their staff record.
  const file = record?.photo ? new URL(record.photo, "http://local").searchParams.get("file") : null;
  const photo = await readPrivatePhoto(file && /^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(file) ? `staffs/${identity.campus!.id}/${file}` : `accounts/${identity.profile.id}`);
  if (!photo) return new NextResponse(null, { status: 404 });
  return new NextResponse(photo.body, { headers: { "Content-Type": photo.headers.get("content-type") ?? "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

export async function POST(request: NextRequest) {
  const found = await me(request);
  if (!found) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { identity, record } = found;
  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Upload a valid photo." }, { status: 400 });
  if (record) {
    const campusId = identity.campus!.id;
    const result = await uploadImage(form.get("file"), `staffs/${campusId}`, PHOTO_BUCKET);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    const url = `/api/portal/photo?${new URLSearchParams({ campus: identity.campus!.slug, kind: "staff", id: record.id, file: result.url })}`;
    await db.update(staff).set({ photographUrl: url }).where(eq(staff.id, record.id));
  } else {
    const result = await saveAccountPhoto(form.get("file"), identity.profile.id);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  }
  await db.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: identity.campus?.id ?? null, action: "own_photo_updated", entityType: "profile", entityId: identity.profile.id, metadata: {} });
  return NextResponse.json({ ok: true });
}
