"use client";

import { useCallback, useEffect, useState } from "react";

type Person = { id: string; name: string; email: string | null; profileId: string | null; role: string | null };
type Data = { staff: Person[]; arms: { id: string; className: string; armName: string }[]; classTeachers: { classArmId: string; staffId: string }[] };
const labels: Record<string, string> = { teacher: "Teacher", staff: "Other staff", campus_admin: "Admin", head_of_campus: "Head / Principal" };

export function StaffAccessManager({ campus }: { campus: string }) {
  const [data, setData] = useState<Data>({ staff: [], arms: [], classTeachers: [] });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const url = `/api/portal/staff/access?campus=${encodeURIComponent(campus)}`;
  const load = useCallback(() => fetch(url, { cache: "no-store" }).then(async (r) => { if (r.ok) setData(await r.json()); }), [url]);
  useEffect(() => { void load(); }, [load]);

  async function send(body: object) {
    setBusy(true); setMessage("");
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json().catch(() => ({}));
    setMessage(response.ok ? result.message ?? "Saved." : result.error ?? "Not saved.");
    await load(); setBusy(false);
  }

  return (
    <section className="workspace-panel" style={{ marginTop: 14 }}>
      <h2>Logins and roles</h2>
      <p>New logins use the staff email. The temporary password must be changed at first sign-in.</p>
      <form className="assignment-form" onSubmit={(e) => { e.preventDefault(); void send({ action: "set_login", ...Object.fromEntries(new FormData(e.currentTarget)) }); }}>
        <label className="field"><span>Staff member</span><select name="staffId" required>{data.staff.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="field"><span>Role</span><select name="role">{Object.entries(labels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="field"><span>Temporary password (new logins)</span><input name="password" type="text" minLength={12} autoComplete="off" /></label>
        <button className="button button--burgundy" disabled={busy}>Save access</button>
      </form>
      <div className="student-table-wrap"><table className="student-table"><tbody>{data.staff.filter((p) => p.role).map((p) => <tr key={p.id}><td>{p.name}<small>{p.email}</small></td><td>{labels[p.role!] ?? p.role}</td><td><button type="button" disabled={busy} onClick={() => void send({ action: "remove_login", staffId: p.id })}>Remove access</button></td></tr>)}</tbody></table></div>
      <h2>Class teachers</h2>
      <div className="student-table-wrap"><table className="student-table"><tbody>{data.arms.map((arm) => <tr key={arm.id}><td>{arm.className} {arm.armName}</td><td><select aria-label={`Class teacher for ${arm.className} ${arm.armName}`} disabled={busy} value={data.classTeachers.find((c) => c.classArmId === arm.id)?.staffId ?? ""} onChange={(e) => void send(e.target.value ? { action: "set_class_teacher", classArmId: arm.id, staffId: e.target.value } : { action: "remove_class_teacher", classArmId: arm.id })}><option value="">No class teacher</option>{data.staff.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></td></tr>)}</tbody></table></div>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
