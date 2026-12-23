import { randomUUID } from "node:crypto";

/**
 * Image uploads go to a PUBLIC Supabase Storage bucket using the server-only
 * service-role key. Browsers never receive that key; they POST the file to one
 * of our authorised API routes, which validates and forwards it here.
 */
export const MEDIA_BUCKET = "school-media";
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // Vercel serverless request bodies are capped at ~4.5 MB.
const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export const PHOTO_BUCKET = "person-photos"; // PRIVATE: read only through /api/portal/photo
const readyBuckets = new Set<string>();

function config() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url, key } : null;
}

/** Confirms the bytes really are the image type the browser claimed (not just a renamed file). */
export function detectImageType(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length > 12 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length > 12 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length > 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

async function ensureBucket(base: string, key: string, bucket: string) {
  if (readyBuckets.has(bucket)) return;
  const response = await fetch(`${base}/storage/v1/bucket`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ id: bucket, name: bucket, public: bucket === MEDIA_BUCKET, file_size_limit: MAX_IMAGE_BYTES, allowed_mime_types: Object.keys(EXTENSIONS) }),
    signal: AbortSignal.timeout(10_000),
  });
  // 200 = created; 400/409 = already exists. Anything else is a real failure.
  if (response.ok || response.status === 400 || response.status === 409) { readyBuckets.add(bucket); return; }
  throw new Error(`Storage bucket check failed (${response.status}).`);
}

export type UploadResult = { ok: true; url: string } | { ok: false; error: string; status: number };

export async function uploadImage(file: unknown, folder: string, bucket = MEDIA_BUCKET): Promise<UploadResult> {
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose an image file to upload.", status: 422 };
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: "Images must be 4 MB or smaller. Resize or compress the photo and try again.", status: 413 };
  if (!/^[a-z0-9/_-]{2,80}$/.test(folder)) return { ok: false, error: "Invalid upload folder.", status: 422 };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectImageType(bytes);
  if (!type) return { ok: false, error: "Only JPG, PNG or WebP images can be uploaded.", status: 415 };
  const settings = config();
  if (!settings) return { ok: false, error: "Image storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server.", status: 503 };
  try {
    await ensureBucket(settings.url, settings.key, bucket);
    const objectPath = `${folder}/${randomUUID()}.${EXTENSIONS[type]}`;
    const response = await fetch(`${settings.url}/storage/v1/object/${bucket}/${objectPath}`, {
      method: "POST",
      headers: { apikey: settings.key, Authorization: `Bearer ${settings.key}`, "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable" },
      body: bytes,
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) return { ok: false, error: "The image could not be stored. Please try again.", status: 502 };
    // A private photo has no public address, so only its file name is returned.
    return { ok: true, url: bucket === MEDIA_BUCKET ? `${settings.url}/storage/v1/object/public/${bucket}/${objectPath}` : objectPath.split("/").pop()! };
  } catch (error) {
    console.error("Image upload failed", error);
    return { ok: false, error: "The image storage service did not respond. Please try again.", status: 502 };
  }
}

/** Only accept image addresses we can safely put in a page: https URLs (uploaded or pasted). */
export function cleanImageUrl(input: unknown): string {
  if (typeof input !== "string") return "";
  const value = input.trim();
  if (!value) return "";
  if (value.length > 1000) return "";
  try { return new URL(value).protocol === "https:" ? value : ""; } catch { return ""; }
}

/** Class notes and assignments are PRIVATE: they are only reachable through a short-lived signed link. */
export const FILE_BUCKET = "class-files";
const FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", mp3: "audio/mpeg",
};

export async function uploadClassFile(file: File, folder: string): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!FILE_TYPES[extension]) return { ok: false, error: "Attach a PDF, Word, PowerPoint, JPG, PNG or MP3 file." };
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: "Files must be 4 MB or smaller." };
  const settings = config();
  if (!settings) return { ok: false, error: "File storage is not configured." };
  const headers = { apikey: settings.key, Authorization: `Bearer ${settings.key}` };
  try {
    const bucket = await fetch(`${settings.url}/storage/v1/bucket`, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ id: FILE_BUCKET, name: FILE_BUCKET, public: false, file_size_limit: MAX_IMAGE_BYTES }), signal: AbortSignal.timeout(10_000) });
    if (!bucket.ok && bucket.status !== 400 && bucket.status !== 409) return { ok: false, error: "File storage is unavailable." };
    const path = `${folder}/${randomUUID()}.${extension}`;
    const response = await fetch(`${settings.url}/storage/v1/object/${FILE_BUCKET}/${path}`, { method: "POST", headers: { ...headers, "Content-Type": FILE_TYPES[extension] }, body: new Uint8Array(await file.arrayBuffer()), signal: AbortSignal.timeout(20_000) });
    return response.ok ? { ok: true, path } : { ok: false, error: "The file could not be stored. Please try again." };
  } catch { return { ok: false, error: "File storage did not respond. Please try again." }; }
}

export async function signedClassFileUrl(path: string, name: string) {
  const settings = config();
  if (!settings) return null;
  const response = await fetch(`${settings.url}/storage/v1/object/sign/${FILE_BUCKET}/${path}`, { method: "POST", headers: { apikey: settings.key, Authorization: `Bearer ${settings.key}`, "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 120 }), signal: AbortSignal.timeout(10_000) }).catch(() => null);
  const signed = response?.ok ? ((await response.json()) as { signedURL?: string }).signedURL : null;
  return signed ? `${settings.url}/storage/v1${signed}&download=${encodeURIComponent(name)}` : null;
}

export async function readPrivatePhoto(path: string) {
  const settings = config();
  if (!settings) return null;
  const response = await fetch(`${settings.url}/storage/v1/object/${PHOTO_BUCKET}/${path}`, { headers: { apikey: settings.key, Authorization: `Bearer ${settings.key}` }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  return response?.ok ? response : null;
}

/** A signed-in account's own photo (Super Admin, admins without a staff record, parents). One file per account. */
export async function saveAccountPhoto(file: unknown, profileId: string): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose an image file to upload.", status: 422 };
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: "Photos must be 4 MB or smaller.", status: 413 };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectImageType(bytes);
  if (!type) return { ok: false, error: "Only JPG, PNG or WebP images can be uploaded.", status: 415 };
  const settings = config();
  if (!settings) return { ok: false, error: "Image storage is not configured.", status: 503 };
  try {
    await ensureBucket(settings.url, settings.key, PHOTO_BUCKET);
    const response = await fetch(`${settings.url}/storage/v1/object/${PHOTO_BUCKET}/accounts/${profileId}`, {
      method: "POST",
      headers: { apikey: settings.key, Authorization: `Bearer ${settings.key}`, "Content-Type": type, "x-upsert": "true" },
      body: bytes,
      signal: AbortSignal.timeout(20_000),
    });
    return response.ok ? { ok: true } : { ok: false, error: "The photo could not be stored.", status: 502 };
  } catch { return { ok: false, error: "The image storage service did not respond.", status: 502 }; }
}
