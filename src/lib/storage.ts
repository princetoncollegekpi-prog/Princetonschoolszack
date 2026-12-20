import { randomUUID } from "node:crypto";

/**
 * Image uploads go to a PUBLIC Supabase Storage bucket using the server-only
 * service-role key. Browsers never receive that key; they POST the file to one
 * of our authorised API routes, which validates and forwards it here.
 */
export const MEDIA_BUCKET = "school-media";
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // Vercel serverless request bodies are capped at ~4.5 MB.
const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

let bucketReady = false;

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

async function ensureBucket(base: string, key: string) {
  if (bucketReady) return;
  const response = await fetch(`${base}/storage/v1/bucket`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ id: MEDIA_BUCKET, name: MEDIA_BUCKET, public: true, file_size_limit: MAX_IMAGE_BYTES, allowed_mime_types: Object.keys(EXTENSIONS) }),
    signal: AbortSignal.timeout(10_000),
  });
  // 200 = created; 400/409 = already exists. Anything else is a real failure.
  if (response.ok || response.status === 400 || response.status === 409) { bucketReady = true; return; }
  throw new Error(`Storage bucket check failed (${response.status}).`);
}

export type UploadResult = { ok: true; url: string } | { ok: false; error: string; status: number };

export async function uploadImage(file: unknown, folder: string): Promise<UploadResult> {
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose an image file to upload.", status: 422 };
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: "Images must be 4 MB or smaller. Resize or compress the photo and try again.", status: 413 };
  if (!/^[a-z0-9/_-]{2,80}$/.test(folder)) return { ok: false, error: "Invalid upload folder.", status: 422 };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectImageType(bytes);
  if (!type) return { ok: false, error: "Only JPG, PNG or WebP images can be uploaded.", status: 415 };
  const settings = config();
  if (!settings) return { ok: false, error: "Image storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server.", status: 503 };
  try {
    await ensureBucket(settings.url, settings.key);
    const objectPath = `${folder}/${randomUUID()}.${EXTENSIONS[type]}`;
    const response = await fetch(`${settings.url}/storage/v1/object/${MEDIA_BUCKET}/${objectPath}`, {
      method: "POST",
      headers: { apikey: settings.key, Authorization: `Bearer ${settings.key}`, "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable" },
      body: bytes,
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) return { ok: false, error: "The image could not be stored. Please try again.", status: 502 };
    return { ok: true, url: `${settings.url}/storage/v1/object/public/${MEDIA_BUCKET}/${objectPath}` };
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
