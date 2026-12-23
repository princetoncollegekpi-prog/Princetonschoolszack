"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";

/** "My photo" in the sidebar of staff, parent and Super Admin workspaces. */
export function MyPhoto() {
  const path = usePathname() ?? "";
  const [version, setVersion] = useState(0);
  const [missing, setMissing] = useState(false);
  const [message, setMessage] = useState("");
  const part = path.split("/")[2] ?? "";
  if (!part || part === "student") return null;
  const query = part === "super-admin" ? "" : `campus=${encodeURIComponent(part)}`;

  async function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { setMessage("Choose a photo of 4 MB or less."); return; }
    setMessage("Uploading…");
    const form = new FormData();
    form.set("file", file);
    const response = await fetch(`/api/portal/my-photo?${query}`, { method: "POST", body: form }).catch(() => null);
    if (response?.ok) { setMissing(false); setVersion(Date.now()); setMessage(""); return; }
    setMessage(((await response?.json().catch(() => ({}))) as { error?: string } | undefined)?.error ?? "The photo could not be uploaded.");
  }

  return (
    <label className="my-photo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <span className="record-avatar">{missing ? "☺" : <img src={`/api/portal/my-photo?${query}&v=${version}`} alt="My photo" onError={() => setMissing(true)} />}</span>
      <span>{message || (missing ? "Add my photo" : "Change my photo")}</span>
      <input type="file" accept="image/jpeg,image/png,image/webp" className="student-file-input" onChange={upload} />
    </label>
  );
}
