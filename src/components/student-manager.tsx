"use client";

import { SchoolCrest } from "@/components/school-crest";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SelectAllCheckbox } from "@/components/select-all";
import { PhotoButton, RecordAvatar } from "@/components/record-photo";
import { uploadPhoto } from "@/lib/upload-photo";

type StudentRow = {
  id: string;
  admissionNumber: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  dateOfBirth: string | null;
  gender: string | null;
  classArmId: string | null;
  className?: string | null;
  armName?: string | null;
  guardianName?: string | null;
  guardianRelationship?: string | null;
  guardianPhone?: string | null;
  guardianEmail?: string | null;
  photographUrl?: string | null;
  status: string;
  admissionDate: string | null;
};
type ClassOption = { id: string; className: string; armName: string };

function parseStudentCsv(source: string) {
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const current = source[index];
    if (quoted) { if (current === '"' && source[index + 1] === '"') { cell += '"'; index += 1; } else if (current === '"') quoted = false; else cell += current; }
    else if (current === '"' && !cell) quoted = true;
    else if (current === ",") { row.push(cell.trim()); cell = ""; }
    else if (current === "\n" || current === "\r") { if (current === "\r" && source[index + 1] === "\n") index += 1; row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ""; }
    else cell += current;
  }
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  if (quoted || rows.length < 2) throw new Error("The CSV must contain a header and at least one student row, with all quotes closed.");
  const headers = rows[0].map((header) => header.toLowerCase().replace(/[^a-z0-9]/g, ""));
  return rows.slice(1).map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
}

export function StudentManager({ initialStudents, classes, campus, logoUrl }: { initialStudents: StudentRow[]; classes: ClassOption[]; campus: string; logoUrl?: string }) {
  const [students, setStudents] = useState(initialStudents);
  const [showForm, setShowForm] = useState(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(200);
  const [busy, setBusy] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const csvInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [logins, setLogins] = useState<{ admissionNumber: string; password: string }[]>([]);

  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [filters, setFilters] = useState({ className: "", classArmId: "", gender: "", status: "" });

  const [choices, setChoices] = useState<{ subjects: { id: string; name: string; code: string }[]; exclusions: { studentId: string; subjectId: string }[] }>({ subjects: [], exclusions: [] });
  const subjectsUrl = `/api/portal/students/subjects?campus=${encodeURIComponent(campus)}`;
  useEffect(() => {
    void fetch(subjectsUrl).then(async (response) => { if (response.ok) setChoices(await response.json()); else setError("Subject choices could not be loaded."); }).catch(() => setError("Subject choices could not be loaded."));
  }, [subjectsUrl]);

  async function assignSubject(subjectId: string, takes: boolean) {
    const name = choices.subjects.find((item) => item.id === subjectId)?.name;
    if (!window.confirm(`Mark ${chosen.length} student(s) as ${takes ? "taking" : "NOT taking"} ${name}?${hidden ? ` ${hidden} of them are hidden by the current search or filters.` : ""}`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(subjectsUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: chosen.map((student) => student.id), subjectId, takes }) });
      if (!response.ok) throw new Error("Subject choices could not be saved.");
      setChoices((current) => ({ ...current, exclusions: [...current.exclusions.filter((item) => item.subjectId !== subjectId || !picked.has(item.studentId)), ...(takes ? [] : chosen.map((student) => ({ studentId: student.id, subjectId })))] }));
      setMessage(`${name} updated for ${chosen.length} student(s).`);
    } catch (subjectError) { setError(subjectError instanceof Error ? subjectError.message : "Subject choices could not be saved."); }
    finally { setBusy(false); }
  }

  const notTaking = (studentId: string) => choices.exclusions.filter((item) => item.studentId === studentId).map((item) => choices.subjects.find((subject) => subject.id === item.subjectId)?.code).filter(Boolean).join(", ");

  const filtered = useMemo(() => students.filter((student) => {
    const text = `${student.firstName} ${student.middleName ?? ""} ${student.lastName} ${student.admissionNumber} ${student.className ?? ""}`.toLowerCase();
    return text.includes(query.toLowerCase().trim())
      && (!filters.className || student.className === filters.className)
      && (!filters.classArmId || student.classArmId === filters.classArmId)
      && (!filters.gender || student.gender === filters.gender)
      && (!filters.status || student.status === filters.status);
  }), [students, query, filters]);

  const chosen = students.filter((student) => picked.has(student.id));
  const shown = filtered.slice(0, limit);
  const hidden = chosen.length - filtered.filter((student) => picked.has(student.id)).length;

  function select(rows: StudentRow[], on: boolean) {
    setPicked((current) => {
      const next = new Set(current);
      for (const row of rows) if (on) next.add(row.id); else next.delete(row.id);
      return next;
    });
  }

  async function applyBulk(change: { classArmId?: string; status?: string }, description: string) {
    if (!window.confirm(`${description} for ${chosen.length} student(s)?${hidden ? ` ${hidden} of them are hidden by the current search or filters.` : ""}`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/portal/students?campus=${encodeURIComponent(campus)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: chosen.map((student) => student.id), ...change }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "The student records could not be saved.");
      const arm = classes.find((option) => option.id === change.classArmId);
      setStudents((items) => items.map((item) => picked.has(item.id) ? { ...item, ...change, ...(arm ? { className: arm.className, armName: arm.armName } : {}) } : item));
      setMessage(`${chosen.length} student record(s) updated.`);
      setPicked(new Set());
    } catch (bulkError) { setError(bulkError instanceof Error ? bulkError.message : "The student records could not be saved."); }
    finally { setBusy(false); }
  }

  function exportChosen() {
    // A leading quote stops spreadsheet programs running a cell as a formula.
    const cell = (input: string | null | undefined) => `"${(input ?? "").replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [["Admission number", "First name", "Middle name", "Surname", "Gender", "Class", "Arm", "Status", "Guardian", "Phone", "Email"],
      ...chosen.map((s) => [s.admissionNumber, s.firstName, s.middleName, s.lastName, s.gender, s.className, s.armName, s.status, s.guardianName, s.guardianPhone, s.guardianEmail])];
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map((row) => row.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
    link.download = "students.csv"; link.click(); URL.revokeObjectURL(link.href);
  }

  function downloadLogins() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["Admission number,Password\r\n" + logins.map((l) => `"${l.admissionNumber}","${l.password.replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`).join("\r\n")], { type: "text/csv" }));
    link.download = "student-logins.csv"; link.click(); URL.revokeObjectURL(link.href);
  }

  const filterSelect = (key: keyof typeof filters, label: string, options: [string, string][]) =>
    <select aria-label={label} value={filters[key]} onChange={(event) => setFilters((current) => ({ ...current, [key]: event.target.value }))}><option value="">{label}: all</option>{options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select>;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const form = event.currentTarget;
    const fields = new FormData(form);
    const photo = fields.get("photo");
    fields.delete("photo");
    const payload = Object.fromEntries(fields.entries());
    try {
      const response = await fetch(`/api/portal/students?campus=${encodeURIComponent(campus)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as { error?: string; student?: StudentRow; password?: string };
      if (!response.ok || !result.student) throw new Error(result.error ?? "The student record could not be saved.");
      const classChoice = classes.find((option) => option.id === result.student?.classArmId);
      const complete = { ...result.student, className: classChoice?.className ?? null, armName: classChoice?.armName ?? null, guardianRelationship: String(payload.relationship), guardianPhone: String(payload.guardianPhone), guardianEmail: String(payload.guardianEmail) };
      let photoError = "";
      if (photo instanceof File && photo.size) {
        const uploaded = await uploadPhoto(campus, "student", complete.id, photo);
        if (uploaded.url) complete.photographUrl = uploaded.url;
        else photoError = `The student was saved, but the photo was not: ${uploaded.error ?? "upload failed."} Use "Add photo" in the list.`;
      }
      setStudents((items) => [...items, complete].sort((left, right) => left.lastName.localeCompare(right.lastName)));
      setMessage(`${complete.firstName} ${complete.lastName} was added to this campus register.`);
      if (result.password) setLogins((items) => [...items, { admissionNumber: complete.admissionNumber, password: result.password! }]);
      form.reset();
      setShowForm(false);
      if (photoError) setError(photoError);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The student record could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function importCsv(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setImportBusy(true); setError(""); setMessage("");
    try {
      if (file.size > 5_000_000) throw new Error("Choose a CSV file smaller than 5 MB.");
      const rows = parseStudentCsv(await file.text());
      const records = rows.map((row) => {
        const classOption = classes.find((item) => item.className.toLowerCase() === String(row.classname ?? "").trim().toLowerCase() && item.armName.toLowerCase() === String(row.armname ?? "").trim().toLowerCase());
        const rawGender = String(row.gender ?? "").trim().toLowerCase();
        return {
          admissionNumber: row.admissionnumber,
          username: row.username,
          password: row.password,
          firstName: row.firstname,
          middleName: row.middlename,
          lastName: row.lastname,
          dateOfBirth: row.dateofbirth,
          gender: rawGender === "female" ? "Female" : rawGender === "male" ? "Male" : row.gender,
          address: row.address,
          admissionDate: row.admissiondate,
          previousSchool: row.previousschool,
          classArmId: row.classarmid || classOption?.id || "",
          emergencyInformation: row.emergencyinformation,
          guardianName: row.guardianname,
          relationship: row.relationship,
          guardianPhone: row.guardianphone,
          guardianEmail: row.guardianemail,
          guardianAddress: row.guardianaddress,
        };
      });
      // The server takes 500 rows per request, so larger files are sent in batches.
      let summary = "";
      for (let start = 0; start < records.length; start += 500) {
        const response = await fetch(`/api/portal/students/import?campus=${encodeURIComponent(campus)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ students: records.slice(start, start + 500) }) });
        const result = await response.json() as { error?: string; message?: string; credentials?: { admissionNumber: string; password: string }[] };
        if (!response.ok) throw new Error(`${result.error ?? "Student batch could not be imported."}${records.length > 500 ? ` (Batch starting at file row ${start + 2}; ${start} earlier rows were already imported. Remove them before retrying.)` : ""}`);
        setLogins((items) => [...items, ...(result.credentials ?? [])]);
        summary = records.length > 500 ? `${records.length} students imported.` : result.message ?? "";
      }
      const rosterResponse = await fetch(`/api/portal/students?campus=${encodeURIComponent(campus)}`, { cache: "no-store" });
      const roster = await rosterResponse.json() as { students?: StudentRow[]; error?: string };
      if (!rosterResponse.ok || !roster.students) throw new Error(roster.error ?? "Import completed, but the roster could not be refreshed.");
      setStudents(roster.students);
      setMessage(summary || "Student CSV imported.");
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "Student CSV import failed.");
    } finally {
      setImportBusy(false); input.value = "";
    }
  }

  const [printJob, setPrintJob] = useState<{ type: "cards" | "list"; rows: StudentRow[] } | null>(null);
  useEffect(() => {
    if (!printJob) return;
    let cancelled = false;
    // Photos and the logo must finish loading or they print as empty boxes.
    // The job is not cleared afterwards: some phones report "printed" before the page is drawn.
    void Promise.all(Array.from(document.querySelectorAll<HTMLImageElement>(".bulk-print img"), (img) => img.decode().catch(() => {}))).then(() => { if (!cancelled) window.print(); });
    return () => { cancelled = true; };
  }, [printJob]);

  const printIdCard = (student: StudentRow) => setPrintJob({ type: "cards", rows: [student] });

  function printChosen(job: "cards" | "list") {
    if (window.confirm(`Prepare ${job === "cards" ? "ID cards" : "a student list"} for ${chosen.length} student(s)?${hidden ? ` ${hidden} of them are hidden by the current search or filters.` : ""}`)) setPrintJob({ type: job, rows: chosen });
  }

  const fullName = (student: StudentRow) => [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" ");

  const idCard = (student: StudentRow) => <div className="student-id-card"><div className="student-id-card__top"><span className="student-id-card__crest"><SchoolCrest logoUrl={logoUrl} className="crest-fill" /></span><span><strong>PRINCETON SCHOOLS</strong><small>THE SPIRIT OF ACHIEVEMENT</small></span></div><div className="student-id-card__body"><div className="student-id-card__photo">{student.photographUrl ? <img src={student.photographUrl} alt="" /> : <span>{`${student.firstName[0]}${student.lastName[0]}`.toUpperCase()}</span>}</div><div><p>STUDENT IDENTIFICATION</p><h2>{fullName(student)}</h2><dl><dt>Admission no.</dt><dd>{student.admissionNumber}</dd><dt>Campus / class</dt><dd>{campus}{student.className ? ` · ${student.className} ${student.armName ?? ""}` : ""}</dd><dt>Academic year</dt><dd>________________</dd></dl></div></div><div className="student-id-card__footer">9/33 Olatunde Omole Street · Surulere, Lagos</div></div>;

  return (
    <div className="student-manager">
      <div className="student-toolbar">
        <label className="inbox-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, admission number or class" aria-label="Search student register" /></label>
        <div className="student-toolbar__actions"><a className="student-template-link" href="/templates/student-import-template.csv" download>CSV template ↓</a><button type="button" className="button button--outline-academic" disabled={importBusy} onClick={() => csvInput.current?.click()}>{importBusy ? "Importing batch…" : "Import CSV"}</button><input ref={csvInput} className="student-file-input" type="file" accept=".csv,text/csv" aria-label="Choose student CSV file" onChange={importCsv} /><button type="button" className="button button--burgundy" onClick={() => { setShowForm((open) => !open); setError(""); setMessage(""); }}>{showForm ? "Close registration" : "+ Register student"}</button></div>
      </div>
      {message && <p className="workspace-toast" role="status">✓ {message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {logins.length > 0 && <div className="workspace-toast" role="status"><strong>New student logins (copy or download before leaving this page)</strong><ul>{logins.slice(0, 20).map((login) => <li key={login.admissionNumber}>{login.admissionNumber} · password {login.password}</li>)}</ul>{logins.length > 20 && <p>and {logins.length - 20} more in the download.</p>}<button type="button" className="student-print-button" onClick={downloadLogins}>Download CSV</button></div>}
      {showForm && <form className="student-registration" onSubmit={submit}>
        <div className="form-heading"><div><p className="eyebrow eyebrow--dark">New campus record</p><h3>Register a student</h3></div><span className="form-heading__required">* Required fields</span></div>
        <fieldset><legend><span>01</span> Student details</legend><div className="form-grid">
          <label className="field"><span>Admission number <b>*</b></span><input name="admissionNumber" autoCapitalize="characters" maxLength={60} placeholder="e.g. PC/24/1568" required /></label>
          <label className="field"><span>Class & arm</span><select name="classArmId" defaultValue=""><option value="">Assign later</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.className} · {item.armName}</option>)}</select></label>
          <label className="field"><span>First name <b>*</b></span><input name="firstName" autoComplete="given-name" maxLength={80} required /></label>
          <label className="field"><span>Middle name</span><input name="middleName" maxLength={80} /></label>
          <label className="field"><span>Surname <b>*</b></span><input name="lastName" autoComplete="family-name" maxLength={80} required /></label>
          <label className="field"><span>Date of birth <b>*</b></span><input name="dateOfBirth" type="date" max={new Date().toISOString().slice(0, 10)} required /></label>
          <label className="field"><span>Gender <b>*</b></span><select name="gender" defaultValue="" required><option value="" disabled>Select</option><option>Female</option><option>Male</option></select></label>
          <label className="field"><span>Admission date <b>*</b></span><input name="admissionDate" type="date" required /></label>
          <label className="field field--wide"><span>Home address</span><input name="address" maxLength={900} autoComplete="street-address" /></label>
          <label className="field"><span>Passport photo</span><input name="photo" type="file" accept="image/jpeg,image/png,image/webp" /></label>
          <label className="field"><span>Previous school</span><input name="previousSchool" maxLength={180} /></label>
          <label className="field"><span>Medical / emergency notes</span><input name="emergencyInformation" maxLength={1500} /></label>
        </div></fieldset>
        <fieldset><legend><span>02</span> Parent / guardian</legend><div className="form-grid">
          <label className="field"><span>Full name <b>*</b></span><input name="guardianName" maxLength={180} autoComplete="name" required /></label>
          <label className="field"><span>Relationship <b>*</b></span><input name="relationship" maxLength={60} placeholder="Parent, guardian…" required /></label>
          <label className="field"><span>Phone number <b>*</b></span><input name="guardianPhone" type="tel" maxLength={40} autoComplete="tel" required /></label>
          <label className="field"><span>Email address <b>*</b></span><input name="guardianEmail" type="email" maxLength={254} autoComplete="email" required /></label>
          <label className="field field--wide"><span>Guardian address (if different)</span><input name="guardianAddress" maxLength={900} /></label>
        </div></fieldset>
        <div className="student-form-actions"><p>The new student and guardian link are recorded together. Medical notes are restricted to authorised campus staff.</p><button className="button button--burgundy" disabled={busy}>{busy ? "Saving student…" : "Save student record"}<span aria-hidden="true">→</span></button></div>
      </form>}
      <div className="student-table-heading"><div><p className="eyebrow eyebrow--burgundy">Campus register</p><h2>Student records</h2></div><span>{filtered.length} shown · {students.length} total</span></div>
      <div className="select-all">
        {filterSelect("className", "Class", [...new Set(classes.map((item) => item.className))].map((name) => [name, name]))}
        {filterSelect("classArmId", "Arm", classes.map((item) => [item.id, `${item.className} · ${item.armName}`]))}
        {filterSelect("gender", "Gender", [["Female", "Female"], ["Male", "Male"]])}
        {filterSelect("status", "Status", ["active", "graduated", "withdrawn", "transferred"].map((s) => [s, s]))}
      </div>
      <SelectAllCheckbox label={`Select all ${filtered.length} matching`} selected={chosen.length - hidden} total={filtered.length} disabled={busy} onChange={(on) => select(filtered, on)} />
      <div className="select-all">
        {filtered.length > shown.length && <button type="button" onClick={() => select(shown, true)}>Select the {shown.length} on screen</button>}
        <button type="button" disabled={busy} onClick={() => setPicked((current) => { const next = new Set(current); for (const s of filtered) if (!next.delete(s.id)) next.add(s.id); return next; })}>Invert selection</button>
        {chosen.length > 0 && <>
          <strong>{chosen.length} selected{hidden ? ` (${hidden} hidden by filters)` : ""}</strong>
          <button type="button" onClick={() => setPicked(new Set())}>Clear all</button>
          <select aria-label="Move selected to class" value="" disabled={busy} onChange={(event) => { const arm = classes.find((item) => item.id === event.target.value); if (arm) void applyBulk({ classArmId: arm.id }, `Move to ${arm.className} · ${arm.armName}`); }}><option value="">Move to class…</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.className} · {item.armName}</option>)}</select>
          <select aria-label="Set status of selected" value="" disabled={busy} onChange={(event) => { if (event.target.value) void applyBulk({ status: event.target.value }, `Set status to ${event.target.value}`); }}><option value="">Set status…</option>{["active", "graduated", "withdrawn", "transferred"].map((s) => <option key={s}>{s}</option>)}</select>
          {[false, true].map((takes) => <select key={String(takes)} aria-label={takes ? "Restore a subject" : "Remove a subject"} value="" disabled={busy} onChange={(event) => { if (event.target.value) void assignSubject(event.target.value, takes); }}><option value="">{takes ? "Takes subject…" : "Does not take…"}</option>{choices.subjects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>)}
          <button type="button" onClick={exportChosen}>Export CSV</button>
          <button type="button" onClick={() => printChosen("cards")}>Print ID cards</button>
          <button type="button" onClick={() => printChosen("list")}>Print student list</button>
        </>}
      </div>
      {filtered.length === 0 ? <div className="workspace-empty"><span>♧</span><h3>{students.length ? "No students match this search." : "No students registered yet."}</h3><p>{students.length ? "Try another name, admission number or class." : "Create your first campus record using the registration form. No sample students are included."}</p></div> : <div className="student-table-wrap"><table className="student-table"><thead><tr><th><span className="sr-only">Select</span></th><th>Student</th><th>Admission no.</th><th>Class</th><th>Parent / guardian</th><th>Contact</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{shown.map((student) => <tr key={student.id}><td><input type="checkbox" aria-label={`Select ${fullName(student)}`} disabled={busy} checked={picked.has(student.id)} onChange={(event) => select([student], event.target.checked)} /></td><td><div className="record-person"><RecordAvatar url={student.photographUrl} name={fullName(student)} /><div><strong>{fullName(student)}</strong><small>{student.dateOfBirth ? `DOB ${student.dateOfBirth}` : "Date of birth not recorded"}</small></div></div></td><td><span className="student-number">{student.admissionNumber}</span></td><td>{student.className ? `${student.className} · ${student.armName ?? "—"}` : <span className="muted-dash">Not assigned</span>}{notTaking(student.id) && <small>Not taking: {notTaking(student.id)}</small>}</td><td>{student.guardianName ?? "—"}<small>{student.guardianRelationship ?? ""}</small></td><td>{student.guardianPhone ? <a href={`tel:${student.guardianPhone}`}>{student.guardianPhone}</a> : "—"}<small>{student.guardianEmail ?? ""}</small></td><td><span className={`student-status student-status--${student.status}`}>{student.status}</span></td><td><span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}><PhotoButton campus={campus} kind="student" id={student.id} url={student.photographUrl} onError={setError} onChange={(url) => setStudents((items) => items.map((item) => item.id === student.id ? { ...item, photographUrl: url } : item))} /><button className="student-print-button" type="button" onClick={() => printIdCard(student)}>Print ID card</button></span></td></tr>)}</tbody></table></div>}
      {filtered.length > limit && <button type="button" className="button button--burgundy" onClick={() => setLimit(limit + 200)}>Show more ({filtered.length - limit} left)</button>}
      {printJob && createPortal(<div className="bulk-print">{printJob.type === "cards"
        ? <div className="bulk-print__cards">{printJob.rows.map((student) => <div key={student.id}>{idCard(student)}</div>)}</div>
        : <><h2>Student list ({printJob.rows.length})</h2><table><thead><tr><th>Admission no.</th><th>Name</th><th>Gender</th><th>Class</th><th>Status</th><th>Guardian</th><th>Phone</th></tr></thead><tbody>{printJob.rows.map((s) => <tr key={s.id}><td>{s.admissionNumber}</td><td>{fullName(s)}</td><td>{s.gender ?? "—"}</td><td>{s.className ? `${s.className} · ${s.armName ?? ""}` : "—"}</td><td>{s.status}</td><td>{s.guardianName ?? "—"}</td><td>{s.guardianPhone ?? "—"}</td></tr>)}</tbody></table></>}</div>, document.body)}
    </div>
  );
}
