"use client";

import { useEffect, useState } from "react";
import { ATTENDANCE_STATUSES, type AttendanceTotals } from "@/lib/attendance";

type Data = {
  today: string; date: string;
  classes: { id: string; label: string }[];
  terms: { id: string; name: string; session: string; startsOn: string; endsOn: string }[];
  pupils: { id: string; admissionNumber: string; firstName: string; lastName: string; totals: AttendanceTotals }[];
  marks: { studentId: string; status: string; note: string | null }[];
};
type Mark = { status: string; note: string };

export function AttendanceRegister({ campus }: { campus: string }) {
  const [classArmId, setClassArmId] = useState("");
  const [date, setDate] = useState("");
  const [termId, setTermId] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const base = `/api/portal/attendance?campus=${encodeURIComponent(campus)}`;
  const wanted = `${base}&classArmId=${classArmId}&date=${date}&termId=${termId}`;
  const [loaded, setLoaded] = useState("");
  // Never show one class's register under another's name while the next one loads.
  const ready = !!data && loaded === wanted;

  useEffect(() => {
    let alive = true;
    fetch(wanted, { cache: "no-store" }).then(async (r) => {
      const result = await r.json();
      if (!alive) return;
      if (!r.ok) { setMessage(result.error ?? "The register could not be loaded."); return; }
      setData(result);
      setMarks(Object.fromEntries((result as Data).marks.map((m) => [m.studentId, { status: m.status, note: m.note ?? "" }])));
      setLoaded(wanted);
    }).catch(() => { if (alive) setMessage("The register could not be loaded."); });
    return () => { alive = false; };
  }, [wanted, version]);

  const set = (id: string, change: Partial<Mark>) => setMarks((all) => ({ ...all, [id]: { ...(all[id] ?? { status: "", note: "" }), ...change } }));
  const pick = (run: () => void) => { run(); setMessage(""); };

  async function save() {
    if (!data) return;
    setBusy(true); setMessage("");
    try {
      const rows = data.pupils.map((p) => ({ studentId: p.id, status: marks[p.id]?.status ?? "", note: marks[p.id]?.note ?? "" }));
      const response = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ classArmId, date: data.date, marks: rows }) });
      const result = await response.json();
      setMessage(response.ok ? "Register saved." : result.error ?? "Not saved.");
      if (response.ok) setVersion((v) => v + 1);
    } catch { setMessage("Not saved. Check your connection."); }
    finally { setBusy(false); }
  }

  if (data && !data.classes.length) return <p>No class is assigned to you. Ask an administrator to make you a class teacher.</p>;
  return (
    <section className="workspace-panel">
      <div className="assignment-form">
        <label className="field"><span>Class</span><select value={classArmId} onChange={(e) => pick(() => setClassArmId(e.target.value))}><option value="">Choose a class</option>{data?.classes.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
        <label className="field"><span>Date</span><input type="date" value={date || data?.date || ""} max={data?.today} onChange={(e) => pick(() => setDate(e.target.value))} /></label>
        <label className="field"><span>Totals for term</span><select value={termId} onChange={(e) => pick(() => setTermId(e.target.value))}><option value="">None</option>{data?.terms.map((t) => <option key={t.id} value={t.id}>{t.session} {t.name}</option>)}</select></label>
      </div>
      {classArmId && !ready && !message && <p>Loading…</p>}
      {classArmId && ready && (data.pupils.length ? <>
        <p><button type="button" className="button button--outline-academic" onClick={() => data.pupils.forEach((p) => { if (!marks[p.id]?.status) set(p.id, { status: "present" }); })}>Mark the rest present</button></p>
        <div className="student-table-wrap"><table className="student-table"><thead><tr><th>Pupil</th><th>Mark</th><th>Note</th>{termId && <th>Term: present / absent / late / excused</th>}</tr></thead>
          <tbody>{data.pupils.map((p) => <tr key={p.id}>
            <td>{p.lastName}, {p.firstName}<small>{p.admissionNumber}</small></td>
            <td><select aria-label={`Attendance for ${p.firstName} ${p.lastName}`} value={marks[p.id]?.status ?? ""} onChange={(e) => set(p.id, { status: e.target.value })}><option value="">Not marked</option>{ATTENDANCE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select></td>
            <td><input aria-label={`Note for ${p.firstName} ${p.lastName}`} value={marks[p.id]?.note ?? ""} maxLength={240} onChange={(e) => set(p.id, { note: e.target.value })} /></td>
            {termId && <td>{ATTENDANCE_STATUSES.map((s) => p.totals[s]).join(" / ")}</td>}
          </tr>)}</tbody></table></div>
        <p><button type="button" className="button button--burgundy" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save register"}</button></p>
      </> : <p>There are no active pupils in this class.</p>)}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
