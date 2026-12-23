/** Attaches a photo to a record that has just been registered. Returns an error message, or the photo address. */
export async function uploadPhoto(campus: string, kind: "student" | "staff", id: string, file: File): Promise<{ url?: string; error?: string }> {
  if (file.size > 4 * 1024 * 1024) return { error: "The photo is larger than 4 MB." };
  const form = new FormData();
  form.set("file", file); form.set("kind", kind); form.set("id", id);
  try {
    const response = await fetch(`/api/portal/photo?campus=${encodeURIComponent(campus)}`, { method: "POST", body: form });
    return (await response.json()) as { url?: string; error?: string };
  } catch { return { error: "Check your connection." }; }
}
