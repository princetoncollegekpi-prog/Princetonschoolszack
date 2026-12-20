"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const roles = [
  ["student", "Student"],
  ["parent", "Parent / guardian"],
  ["teacher", "Teacher"],
  ["head_of_campus", "Head of Campus"],
  ["campus_admin", "Administrative staff"],
  ["staff", "Other staff"],
] as const;

export function PortalLoginForm({ campus, initialRole }: { campus: string; initialRole?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [role, setRole] = useState(roles.some(([value]) => value === initialRole) ? initialRole! : "student");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password"), role, campus }),
      });
      const result = (await response.json()) as { error?: string; redirectTo?: string };
      if (!response.ok || !result.redirectTo) throw new Error(result.error ?? "Unable to sign in.");
      router.replace(result.redirectTo);
      router.refresh();
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Sign-in is temporarily unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="portal-login-form" onSubmit={submit}>
      <label className="field"><span>I’m signing in as</span><select value={role} onChange={(event) => setRole(event.target.value)}>{roles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="field"><span>{role === "student" ? "Student username" : "Email address"}</span><input name="email" type={role === "student" ? "text" : "email"} autoCapitalize="none" autoCorrect="off" autoComplete="username" maxLength={254} placeholder={role === "student" ? "e.g. pra027" : "name@example.com"} required /></label>
      <label className="field"><span>Password</span><input name="password" type="password" autoComplete="current-password" maxLength={256} placeholder="Your password" required /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button--burgundy portal-login-form__submit" disabled={busy}>{busy ? "Checking your account…" : "Sign in securely"}<span aria-hidden="true">→</span></button>
      <p className="portal-login-form__note">Sign-in verifies your account and assigned campus role. If you cannot access your account, contact your campus office.</p>
      <Link className="portal-login-recovery" href="/portal/forgot-password">Forgot your password?</Link>
    </form>
  );
}

export function SuperAdminLoginForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password"), role: "super_admin", campus: "central" }),
      });
      const result = (await response.json()) as { error?: string; redirectTo?: string };
      if (!response.ok || !result.redirectTo) throw new Error(result.error ?? "Unable to sign in.");
      router.replace(result.redirectTo);
      router.refresh();
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Sign-in is temporarily unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="portal-login-form" onSubmit={submit}>
      <label className="field"><span>Administrator email</span><input name="email" type="email" autoComplete="username" maxLength={254} required /></label>
      <label className="field"><span>Password</span><input name="password" type="password" autoComplete="current-password" maxLength={256} required /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button--burgundy portal-login-form__submit" disabled={busy}>{busy ? "Checking your account…" : "Open central workspace"}<span aria-hidden="true">→</span></button>
      <p className="portal-login-form__note">This entry is restricted to the single Super Admin provisioned through the one-time secure bootstrap.</p>
    </form>
  );
}
