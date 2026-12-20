"use client";

import { useState } from "react";

type Campus = { id: string; slug: string; name: string; division: string; active: boolean };

export function LanSyncConsole({ campuses }: { campuses: Campus[] }) {
  const [campus, setCampus] = useState(campuses.find((item) => item.active)?.slug ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("results");
    if (!(file instanceof File) || !file.size) return setError("Choose a signed result file exported by the LAN CBT server.");
    setBusy(true); setError(""); setMessage("");
    try {
      const payload = JSON.parse(await file.text()) as unknown;
      const response = await fetch("/api/cbt/lan-results", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json() as { error?: string; summary?: { imported: number; duplicate: number; conflict: number; rejected: number }; issues?: { attemptUid: string; reason: string }[] };
      if (!response.ok || !result.summary) throw new Error(result.error ?? "The LAN result file could not be verified.");
      const counts = result.summary;
      setMessage(`${counts.imported} imported · ${counts.duplicate} already synchronized · ${counts.conflict} conflicts · ${counts.rejected} rejected.`);
      if (result.issues?.length) setError(result.issues.slice(0, 3).map((issue) => `${issue.attemptUid}: ${issue.reason}`).join(" · "));
      form.reset();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "The result file could not be processed.");
    } finally { setBusy(false); }
  }

  return (
    <div className="lan-sync-console">
      {message && <p className="workspace-toast" role="status">✓ {message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="lan-sync-grid">
        <section className="workspace-panel">
          <div className="workspace-panel__heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Step 1 · Online to LAN</p><h2>Prepare the school Wi-Fi server.</h2></div><span className="workspace-panel__symbol">↓</span></div>
          <p>Download a signed, campus-specific package containing the published exam questions, answer keys for server-side scoring, and active student/class assignments. Transfer it securely to the LAN CBT host and import it in the local administrator console.</p>
          <label className="field"><span>Campus for today’s bundle</span><select value={campus} onChange={(event) => setCampus(event.target.value)}>{campuses.filter((item) => item.active).map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}</select></label>
          {campus ? <a className="button button--burgundy" href={`/api/cbt/lan-package?campus=${encodeURIComponent(campus)}`}>Download signed LAN package <span aria-hidden="true">↓</span></a> : <p className="form-error">Activate a campus before exporting its LAN package.</p>}
          <p className="lan-sync-note">Student devices never receive the answer key. The LAN server keeps it locally and returns only the score configured for that exam.</p>
        </section>
        <section className="workspace-panel">
          <div className="workspace-panel__heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Step 2 · LAN to online</p><h2>Synchronize completed attempts.</h2></div><span className="workspace-panel__symbol">↑</span></div>
          <p>After the LAN server exports a signed result file, restore internet access and upload it here. Each attempt is checked against the original campus, exam, student and question IDs.</p>
          <form className="lan-sync-upload" onSubmit={upload}>
            <label className="field"><span>LAN CBT results file (.json)</span><input name="results" type="file" accept=".json,application/json" required /></label>
            <button className="button button--burgundy" disabled={busy}>{busy ? "Verifying and importing…" : "Verify & synchronize results"}<span aria-hidden="true">→</span></button>
          </form>
          <p className="lan-sync-note">A duplicate file is safe to upload again. Existing submitted results are never overwritten by a different or older attempt.</p>
        </section>
      </div>
      <div className="inbox-privacy-note"><span aria-hidden="true">◈</span><p>Set the same high-entropy <code>LAN_SYNC_SECRET</code> in Vercel and the LAN host’s local environment file. The LAN server verifies signed packages and signs result files with this key. Never place the secret in student devices or the question package.</p></div>
    </div>
  );
}
