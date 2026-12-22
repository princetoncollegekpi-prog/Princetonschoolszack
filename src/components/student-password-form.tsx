"use client";

import { useState } from "react";

export function StudentPasswordForm() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (data.password !== data.confirmation) return setMessage("The new passwords do not match.");
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/portal/student/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Your password was not changed.");
      form.reset();
      setMessage("Password changed. Use the new one next time you sign in.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your password was not changed.");
    } finally { setBusy(false); }
  }

  return (
    <details className="workspace-panel" style={{ marginBottom: 14 }}>
      <summary>Change my password (optional)</summary>
      <form className="portal-login-form" onSubmit={submit}>
        <label className="field"><span>Current password</span><input name="current" type="password" autoComplete="current-password" maxLength={256} required /></label>
        <label className="field"><span>New password (school staff can view it)</span><input name="password" type="password" autoComplete="new-password" minLength={6} maxLength={128} required /></label>
        <label className="field"><span>Confirm new password</span><input name="confirmation" type="password" autoComplete="new-password" minLength={6} maxLength={128} required /></label>
        {message && <p role="status">{message}</p>}
        <button className="button button--burgundy" disabled={busy}>{busy ? "Saving…" : "Change password"}</button>
      </form>
    </details>
  );
}
