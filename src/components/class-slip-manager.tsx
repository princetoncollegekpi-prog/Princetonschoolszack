"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { SchoolCrest } from "@/components/school-crest";

export type SlipStudent = {
  id: string;
  admissionNumber: string;
  username: string | null;
  hasPassword: boolean;
  firstName: string;
  middleName: string | null;
  lastName: string;
  gender: string | null;
  dateOfBirth: string | null;
  photographUrl: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  guardianEmail: string | null;
  guardianAddress: string | null;
};

type ClassOption = { id: string; label: string };
type Credential = { studentId: string; fullName: string; admissionNumber: string; username: string; password: string | null; generated: boolean };

export function ClassSlipManager({ campus, classes, initialClassArmId, students, periodLabel, siteUrl, school }: { school: { name: string; address: string; motto: string; logoUrl: string }; campus: string; classes: ClassOption[]; initialClassArmId: string; students: SlipStudent[]; periodLabel: string; siteUrl: string }) {
  const router = useRouter();
  const [classArmId, setClassArmId] = useState(initialClassArmId);
  const [rows, setRows] = useState(students);
  const [secrets, setSecrets] = useState<Record<string, { username: string; password: string | null }>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");

  const visible = useMemo(() => rows.filter((student) => `${student.firstName} ${student.middleName ?? ""} ${student.lastName} ${student.admissionNumber} ${student.username ?? ""}`.toLowerCase().includes(query.toLowerCase())), [rows, query]);
  const selectedClass = classes.find((item) => item.id === classArmId)?.label ?? "Class";

  async function prepareSlips(reset = false) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/portal/students/credentials?campus=${encodeURIComponent(campus)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ classArmId, reset }) });
      const result = await response.json() as { error?: string; credentials?: Credential[]; notice?: string };
      if (!response.ok || !result.credentials) throw new Error(result.error ?? "Login slips could not be prepared.");
      const nextSecrets: Record<string, { username: string; password: string | null }> = {};
      const usernameById = new Map<string, string>();
      for (const credential of result.credentials) {
        nextSecrets[credential.studentId] = { username: credential.username, password: credential.password };
        usernameById.set(credential.studentId, credential.username);
      }
      setSecrets((current) => ({ ...current, ...nextSecrets }));
      setRows((current) => current.map((row) => { const username = usernameById.get(row.id); return username ? { ...row, username, hasPassword: true } : row; }));
      setNotice(result.notice ?? "Login slips are ready.");
      window.setTimeout(() => window.print(), 250);
    } catch (prepareError) {
      setError(prepareError instanceof Error ? prepareError.message : "Login slips could not be prepared.");
    } finally { setBusy(false); }
  }

  function credentialFor(student: SlipStudent) {
    return secrets[student.id] ?? { username: student.username ?? "—", password: null };
  }

  return (
    <div className="class-slip-manager">
      <div className="slip-toolbar no-print">
        <label className="field"><span>Class register</span><select value={classArmId} onChange={(event) => { router.push(`?class=${encodeURIComponent(event.target.value)}`); }}>{classes.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <label className="inbox-search slip-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search student or username" aria-label="Search class students" /></label>
        <div className="slip-actions"><button className="button button--outline-academic" type="button" disabled={busy} onClick={() => void prepareSlips(false)}>{busy ? "Preparing…" : "Generate missing logins & print"}</button><button className="button button--burgundy" type="button" disabled={busy} onClick={() => void prepareSlips(true)}>Reset & print all slips</button></div>
      </div>
      {notice && <p className="workspace-toast no-print" role="status">✓ {notice}</p>}{error && <p className="form-error no-print" role="alert">{error}</p>}

      <section className="class-detail-table no-print">
        <div className="student-table-wrap"><table className="student-table"><thead><tr><th>Student</th><th>Admission no.</th><th>Username</th><th>Gender / DOB</th><th>Parent contact</th><th>Address</th></tr></thead><tbody>{visible.map((student) => <tr key={student.id}><td><strong>{[student.firstName, student.middleName, student.lastName].filter(Boolean).join(" ")}</strong>{student.photographUrl && <small>Photo on record</small>}</td><td><span className="student-number">{student.admissionNumber}</span></td><td>{credentialFor(student).username}<small>{student.hasPassword ? "Password set" : "No password yet"}</small></td><td>{student.gender ?? "—"}<small>{student.dateOfBirth ?? ""}</small></td><td>{student.guardianName ?? "—"}<small>{student.guardianPhone ?? student.guardianEmail ?? ""}</small></td><td>{student.guardianAddress ?? "—"}</td></tr>)}</tbody></table></div>
      </section>

      <section className="student-slip-sheet" aria-label="Printable student login slips">
        <div className="slip-sheet-header"><div><p className="eyebrow eyebrow--burgundy">Printable credentials</p><h2>{selectedClass} · Student login slips</h2><p>{periodLabel} · Usernames/passwords match the school portal and LAN CBT.</p></div><button type="button" className="button button--burgundy no-print" onClick={() => window.print()}>Print this class ↗</button></div>
        <div className="slip-grid">
          {visible.map((student) => {
            const credential = credentialFor(student);
            const fullName = [student.lastName, student.middleName, student.firstName].filter(Boolean).join(" ").toUpperCase();
            return (
              <article className="student-slip" key={student.id}>
                <header className="student-slip__school"><span className="student-slip__crest"><SchoolCrest logoUrl={school.logoUrl} className="crest-fill" /></span><div><strong>{school.name}</strong><small>{school.address}</small><em>MOTTO : {school.motto}</em></div></header>
                <p className="student-slip__label">STUDENT SLIP</p>
                <div className="student-slip__body">
                  <div className="student-slip__photo">{student.photographUrl ? <img src={student.photographUrl} alt={`${fullName} passport`} /> : <span>{student.firstName[0]}{student.lastName[0]}</span>}</div>
                  <div className="student-slip__details">
                    <h3>{fullName}</h3>
                    <p><b>CLASS :</b> {selectedClass.toUpperCase()}</p>
                    <p>{periodLabel}</p>
                    <p><b>USERNAME :</b> {credential.username}</p>
                    <p><b>PASSWORD :</b> {credential.password ?? (student.hasPassword ? "Hidden · reset to print" : "Not generated")}</p>
                    <p><b>Website :</b> {siteUrl}/portal</p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
