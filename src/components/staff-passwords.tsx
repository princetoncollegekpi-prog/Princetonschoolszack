"use client";
import { useState } from "react";

export function StaffPasswords({ campus }: { campus: string }) {
  const [logins, setLogins] = useState<{ name: string; email: string; password: string | null }[] | null>(null);
  const [error, setError] = useState("");
  async function show() {
    if (logins) return setLogins(null);
    const response = await fetch(`/api/portal/staff/passwords?campus=${encodeURIComponent(campus)}`, { cache: "no-store" });
    if (!response.ok) return setError("Passwords could not be loaded.");
    setError(""); setLogins((await response.json()).logins);
  }
  return <div className="academic-form"><button type="button" className="button button--outline-academic" onClick={show}>{logins ? "Hide staff passwords" : "View staff passwords"}</button>{error && <p className="form-error" role="alert">{error}</p>}
    {logins && <div className="student-table-wrap"><table className="student-table"><thead><tr><th>Staff</th><th>Sign-in email</th><th>Password</th></tr></thead><tbody>{logins.map((l) => <tr key={l.email}><td>{l.name}</td><td>{l.email}</td><td>{l.password ?? "Not available until changed or reset"}</td></tr>)}</tbody></table></div>}</div>;
}
