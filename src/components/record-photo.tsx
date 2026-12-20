"use client";

import { useRef, useState } from "react";

export function RecordAvatar({ url, name }: { url?: string | null; name: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
  // eslint-disable-next-line @next/next/no-img-element
  return <span className="record-avatar" aria-hidden="true">{url ? <img src={url} alt="" /> : initials}</span>;
}

/** Upload / replace / remove one student's or staff member's photograph. */
export function PhotoButton({ campus, kind, id, url, onChange, onError }: { campus: string; kind: "student" | "staff"; id: string; url?: string | null; onChange: (url: string | null) => void; onError: (message: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { onError("Choose a photo of 4 MB or less."); return; }
    setBusy(true); onError("");
    try {
      const form = new FormData(); form.set("file", file); form.set("kind", kind); form.set("id", id);
      const response = await fetch(`/api/portal/photo?campus=${encodeURIComponent(campus)}`, { method: "POST", body: form });
      const result = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!response.ok || !result.url) throw new Error(result.error ?? "The photo could not be uploaded.");
      onChange(result.url);
    } catch (error) { onError(error instanceof Error ? error.message : "The photo could not be uploaded."); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!window.confirm("Remove this photo?")) return;
    setBusy(true); onError("");
    try {
      const response = await fetch(`/api/portal/photo?campus=${encodeURIComponent(campus)}&kind=${kind}&id=${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "The photo could not be removed.");
      onChange(null);
    } catch (error) { onError(error instanceof Error ? error.message : "The photo could not be removed."); }
    finally { setBusy(false); }
  }
  return <span style={{ display: "inline-flex", gap: 6 }}>
    <button type="button" className="student-print-button" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Working…" : url ? "Change photo" : "Add photo"}</button>
    {url && !busy && <button type="button" className="student-print-button" onClick={() => void remove()}>Remove</button>}
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="student-file-input" aria-label={`Choose ${kind} photo`} onChange={upload} />
  </span>;
}
