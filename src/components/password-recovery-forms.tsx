"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export function PasswordResetRequestForm() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    const email = String(new FormData(event.currentTarget).get("email") ?? "");
    try {
      const response = await fetch("/api/auth/password-reset-request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const result = (await response.json()) as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error ?? "The request could not be submitted.");
      setMessage(result.message ?? "If an account matches that email, recovery instructions will be sent.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Recovery is temporarily unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="portal-login-form" onSubmit={submit}>
      {message ? <p className="form-success-message" role="status">{message}</p> : <>
        <label className="field"><span>School account email</span><input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button--burgundy portal-login-form__submit" disabled={busy}>{busy ? "Sending request…" : "Send recovery link"}<span aria-hidden="true">→</span></button>
      </>}
      <Link className="text-link" href="/portal">Back to portal selection <span aria-hidden="true">←</span></Link>
    </form>
  );
}

export function PasswordResetConfirmForm() {
  const [accessToken, setAccessToken] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const token = fragment.get("access_token") ?? "";
    const tokenType = fragment.get("type");
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    const timer = window.setTimeout(() => {
      if (token && (!tokenType || tokenType === "recovery")) setAccessToken(token);
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const confirmation = String(form.get("confirmation") ?? "");
    if (password !== confirmation) return setError("The passwords do not match.");
    if (!accessToken) return setError("This recovery link is invalid or expired. Request a new link.");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessToken, password }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Your password could not be reset.");
      setAccessToken("");
      setComplete(true);
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : "Password recovery is temporarily unavailable.");
    } finally {
      setBusy(false);
    }
  }

  if (complete) return <div className="reset-complete" role="status"><span>✓</span><h2>Password updated.</h2><p>You can now sign in with your new password.</p><Link className="button button--burgundy" href="/portal">Return to sign in <span aria-hidden="true">→</span></Link></div>;
  if (!ready) return <p className="portal-login-form__note">Checking your secure recovery link…</p>;
  if (!accessToken) return <div className="reset-complete"><span>!</span><h2>Recovery link unavailable.</h2><p>The link may have expired or already been used. Request a fresh recovery email.</p><Link className="button button--burgundy" href="/portal/forgot-password">Request a new link <span aria-hidden="true">→</span></Link></div>;

  return (
    <form className="portal-login-form" onSubmit={submit}>
      <label className="field"><span>New password (school administrators can view it for staff)</span><input name="password" type="password" autoComplete="new-password" maxLength={256} required /></label>
      <label className="field"><span>Confirm new password</span><input name="confirmation" type="password" autoComplete="new-password" maxLength={256} required /></label>
      <p className="portal-login-form__note">Choose at least 12 characters. This recovery link is processed once and is not saved in your browser storage.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button--burgundy portal-login-form__submit" disabled={busy}>{busy ? "Updating password…" : "Set new password"}<span aria-hidden="true">→</span></button>
    </form>
  );
}
