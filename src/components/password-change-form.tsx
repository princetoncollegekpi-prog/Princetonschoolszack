"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function PasswordChangeForm({ redirectTo }: { redirectTo: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const confirmation = String(form.get("confirmation") ?? "");
    if (password !== confirmation) return setError("The passwords do not match.");
    if (password.length < 12) return setError("Use at least 12 characters for your new password.");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "The password could not be updated.");
      router.replace(redirectTo);
      router.refresh();
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : "Password change is temporarily unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="portal-login-form" onSubmit={submit}>
      <label className="field"><span>New password</span><input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={256} required /></label>
      <label className="field"><span>Confirm new password</span><input name="confirmation" type="password" autoComplete="new-password" minLength={12} maxLength={256} required /></label>
      <p className="portal-login-form__note">Choose at least 12 characters. Your first-login password must be changed before entering the school workspace.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button--burgundy portal-login-form__submit" disabled={busy}>{busy ? "Updating password…" : "Update password"}<span aria-hidden="true">→</span></button>
    </form>
  );
}
