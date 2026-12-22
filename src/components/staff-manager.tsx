"use client";

import { useEffect, useRef, useState } from "react";
import { PhotoButton, RecordAvatar } from "@/components/record-photo";

type StaffRecord = { id: string; staffNumber: string; fullName: string; contactEmail: string | null; contactPhone: string | null; department: string | null; designation: string | null; employmentDate: string | null; active: boolean; profileId: string | null; photographUrl?: string | null };

function parseCsv(source: string) {
  const rows: string[][] = []; let row: string[] = []; let field = ""; let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) { if (char === '"' && source[i + 1] === '"') { field += '"'; i += 1; } else if (char === '"') quoted = false; else field += char; }
    else if (char === '"' && !field) quoted = true;
    else if (char === ",") { row.push(field.trim()); field = ""; }
    else if (char === "\n" || char === "\r") { if (char === "\r" && source[i + 1] === "\n") i += 1; row.push(field.trim()); if (row.some(Boolean)) rows.push(row); row = []; field = ""; }
    else field += char;
  }
  row.push(field.trim()); if (row.some(Boolean)) rows.push(row);
  if (quoted || rows.length < 2) throw new Error("The CSV needs a header row and at least one complete staff row.");
  const headers = rows[0].map((header) => header.toLowerCase().replace(/[^a-z0-9]/g, ""));
  return rows.slice(1).map((cells) => Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ""])));
}

export function StaffManager({ campus }: { campus: string }) {
  const [rows, setRows] = useState<StaffRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<StaffRecord | null>(null);
  const [role, setRole] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  async function refresh() {
    const response = await fetch(`/api/portal/staff?campus=${encodeURIComponent(campus)}`, { cache: "no-store" });
    const result = await response.json() as { staff?: StaffRecord[]; error?: string };
    if (!response.ok || !result.staff) throw new Error(result.error ?? "Staff list could not be loaded.");
    setRows(result.staff);
  }
  useEffect(() => { let alive = true; fetch(`/api/portal/staff?campus=${encodeURIComponent(campus)}`, { cache: "no-store" }).then(async (response) => { const result = await response.json() as { staff?: StaffRecord[]; error?: string }; if (!response.ok || !result.staff) throw new Error(result.error ?? "Staff list could not be loaded."); return result.staff; }).then((data) => { if (alive) setRows(data); }).catch((loadError: unknown) => { if (alive) setError(loadError instanceof Error ? loadError.message : "Staff list could not be loaded."); }).finally(() => { if (alive) setLoading(false); }); return () => { alive = false; }; }, [campus]);

  function generate(button: HTMLButtonElement) {
    const password = Array.from(crypto.getRandomValues(new Uint32Array(14)), (n) => "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"[n % 55]).join("");
    for (const name of ["password", "confirmPassword"]) { const field = button.form!.elements.namedItem(name) as HTMLInputElement; field.value = password; field.type = "text"; }
    navigator.clipboard?.writeText(password).catch(() => undefined);
  }

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = Object.fromEntries(new FormData(form).entries());
    setBusy(true); setError(""); setMessage("");
    try { const response = await fetch(`/api/portal/staff?campus=${encodeURIComponent(campus)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ record: data }) }); const result = await response.json() as { error?: string; message?: string }; if (!response.ok) throw new Error(result.error ?? "Staff record could not be saved."); await refresh(); form.reset(); setRole(""); setMessage(result.message ?? "Staff record saved. A sign-in profile must be linked separately."); }
    catch (saveError) { setError(saveError instanceof Error ? saveError.message : "Staff record could not be saved."); }
    finally { setBusy(false); }
  }

  async function importCsv(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget; const file = input.files?.[0]; if (!file) return;
    setBusy(true); setError(""); setMessage("");
    try {
      if (file.size > 5_000_000) throw new Error("Choose a CSV file smaller than 5 MB.");
      const records = parseCsv(await file.text()).map((row) => ({ staffNumber: row.staffnumber, fullName: row.fullname, contactEmail: row.contactemail, contactPhone: row.contactphone, department: row.department, designation: row.designation, employmentDate: row.employmentdate }));
      if (records.length > 500) throw new Error("Import up to 500 staff rows per batch.");
      const response = await fetch(`/api/portal/staff?campus=${encodeURIComponent(campus)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ staff: records }) });
      const result = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error ?? "Staff batch could not be imported.");
      await refresh(); setMessage(result.message ?? "Staff CSV imported.");
    } catch (importError) { setError(importError instanceof Error ? importError.message : "Staff CSV import failed."); }
    finally { setBusy(false); input.value = ""; }
  }

  async function update(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editing) return;
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    if (data.active === "false" && !window.confirm(`Mark ${editing.fullName} as left? Their sign-in, class and subject duties are removed.`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/portal/staff?campus=${encodeURIComponent(campus)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...data, id: editing.id }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Staff record could not be saved.");
      window.location.reload();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "Staff record could not be saved."); setBusy(false); }
  }

  const filtered = rows.filter((row) => `${row.staffNumber} ${row.fullName} ${row.contactEmail ?? ""} ${row.designation ?? ""}`.toLowerCase().includes(query.toLowerCase().trim()));
  return <div className="staff-manager">
    {message && <p className="workspace-toast" role="status">✓ {message}</p>}{error && <p className="form-error" role="alert">{error}</p>}
    <div className="student-toolbar"><label className="inbox-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, staff number or email" aria-label="Search staff directory" /></label><div className="student-toolbar__actions"><a className="student-template-link" href="/templates/staff-import-template.csv" download>CSV template ↓</a><button type="button" className="button button--outline-academic" disabled={busy} onClick={() => fileInput.current?.click()}>{busy ? "Importing…" : "Import staff CSV"}</button><input ref={fileInput} className="student-file-input" type="file" accept=".csv,text/csv" aria-label="Choose staff CSV file" onChange={importCsv} /></div></div>
    <form className="academic-form" onSubmit={create}><div><p className="eyebrow eyebrow--dark">Staff directory</p><h3>Register one staff member.</h3></div><div className="form-grid"><label className="field"><span>Staff number <b>*</b></span><input name="staffNumber" maxLength={60} required /></label><label className="field"><span>Full name <b>*</b></span><input name="fullName" maxLength={180} required /></label><label className="field"><span>Work email <b>*</b></span><input name="contactEmail" type="email" maxLength={254} required /></label><label className="field"><span>Phone <b>*</b></span><input name="contactPhone" type="tel" maxLength={40} required /></label><label className="field"><span>Department</span><input name="department" maxLength={100} /></label><label className="field"><span>Designation</span><input name="designation" maxLength={100} /></label><label className="field"><span>Employment date</span><input name="employmentDate" type="date" /></label></div><div><p className="eyebrow eyebrow--dark">Login account</p><p>They sign in with their work email.</p></div><div className="form-grid"><label className="field"><span>Role</span><select name="role" value={role} onChange={(event) => setRole(event.target.value)}><option value="">No login (directory only)</option><option value="teacher">Teacher</option><option value="staff">Non-teaching staff</option><option value="campus_admin">Campus admin (Super Admin only)</option><option value="head_of_campus">Head of campus (Super Admin only)</option></select></label>{role && <><label className="field"><span>Temporary password <b>*</b></span><input name="password" type="password" autoComplete="new-password" required /></label><label className="field"><span>Confirm password <b>*</b></span><input name="confirmPassword" type="password" autoComplete="new-password" required /></label><label className="field"><span>Account status</span><select name="accountStatus"><option value="active">Active</option><option value="inactive">Inactive</option></select></label><button type="button" className="button button--outline-academic" onClick={(event) => generate(event.currentTarget)}>Generate and copy password</button></>}</div><div className="student-form-actions"><p>Copy the password before saving. Class and subject assignments are set below.</p><button className="button button--burgundy" disabled={busy}>{busy ? "Saving…" : "Save staff record"}</button></div></form>
    {editing && <form key={editing.id} className="academic-form" onSubmit={update}><div><p className="eyebrow eyebrow--dark">Edit staff record</p><h3>{editing.fullName}</h3></div>{error && <p className="form-error" role="alert">{error}</p>}<div className="form-grid">
      <label className="field"><span>Staff number</span><input name="staffNumber" defaultValue={editing.staffNumber} maxLength={60} required /></label>
      <label className="field"><span>Full name</span><input name="fullName" defaultValue={editing.fullName} maxLength={180} required /></label>
      <label className="field"><span>Work email</span><input name="contactEmail" type="email" defaultValue={editing.contactEmail ?? ""} maxLength={254} required /></label>
      <label className="field"><span>Phone</span><input name="contactPhone" type="tel" defaultValue={editing.contactPhone ?? ""} maxLength={40} required /></label>
      <label className="field"><span>Department</span><input name="department" defaultValue={editing.department ?? ""} maxLength={100} /></label>
      <label className="field"><span>Designation</span><input name="designation" defaultValue={editing.designation ?? ""} maxLength={100} /></label>
      <label className="field"><span>Employment date</span><input name="employmentDate" type="date" defaultValue={editing.employmentDate ?? ""} /></label>
      <label className="field"><span>Status</span><select name="active" defaultValue={String(editing.active)}><option value="true">Working here</option><option value="false">Left the school</option></select></label>
    </div><div className="student-form-actions"><p>Changing the work email does not change the email used to sign in.</p><button type="button" className="button button--outline-academic" onClick={() => setEditing(null)}>Cancel</button><button className="button button--burgundy" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button></div></form>}
    <div className="student-table-heading"><div><p className="eyebrow eyebrow--burgundy">Campus directory</p><h2>Staff records</h2></div><span>{filtered.length} shown · {rows.length} total</span></div>
    {loading ? <div className="workspace-empty"><span>◌</span><h3>Loading staff directory…</h3></div> : filtered.length ? <div className="student-table-wrap"><table className="student-table"><thead><tr><th>Staff member</th><th>Staff no.</th><th>Department</th><th>Contact</th><th>Account status</th><th>Photo</th><th><span className="sr-only">Edit</span></th></tr></thead><tbody>{filtered.map((row) => <tr key={row.id}><td><div className="record-person"><RecordAvatar url={row.photographUrl} name={row.fullName} /><div><strong>{row.fullName}</strong><small>{row.active ? row.designation ?? "" : "Left the school"}</small></div></div></td><td><span className="student-number">{row.staffNumber}</span></td><td>{row.department ?? "—"}</td><td><a href={`mailto:${row.contactEmail}`}>{row.contactEmail}</a><small>{row.contactPhone}</small></td><td><span className={row.profileId ? "student-status student-status--active" : "student-status student-status--withdrawn"}>{row.profileId ? "Login linked" : "Directory only · login not linked"}</span></td><td><PhotoButton campus={campus} kind="staff" id={row.id} url={row.photographUrl} onError={setError} onChange={(url) => setRows((items) => items.map((item) => item.id === row.id ? { ...item, photographUrl: url } : item))} /></td><td><button type="button" className="student-print-button" onClick={() => { setError(""); setEditing(row); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button></td></tr>)}</tbody></table></div> : <div className="workspace-empty"><span>♙</span><h3>No staff records yet.</h3><p>Register an individual staff member or import the campus CSV roster.</p></div>}
  </div>;
}
