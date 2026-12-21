import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/admin-guard";
import { MAX_IMAGE_BYTES, uploadImage } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const folders = new Set(["logo", "overview", "slides", "photos", "campuses", "news", "gallery"]);

/** Super Admin image upload for the public website. Returns the public URL to store with the content. */
export async function POST(request: NextRequest) {
  const identity = await requireSuperAdmin();
  if (!identity) return NextResponse.json({ error: "Super Admin access is required." }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES + 200_000) return NextResponse.json({ error: "Images must be 4 MB or smaller." }, { status: 413 });
  let form: FormData;
  try { form = await request.formData(); } catch { return NextResponse.json({ error: "Upload a valid image file." }, { status: 400 }); }
  const folder = String(form.get("folder") ?? "");
  if (!folders.has(folder)) return NextResponse.json({ error: "Choose where this image belongs." }, { status: 422 });
  const result = await uploadImage(form.get("file"), `website/${folder}`);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true, url: result.url }, { status: 201 });
}
