"use client";
import { ScoreSheetIO } from "@/components/score-sheet-io";
import { SelectAll } from "@/components/select-all";

import { useCallback, useEffect, useRef, useState } from "react";

type Assessment = { id: string; termId: string; name: string; maxScore: string; classArmIds: string[]; subjectIds: string[]; active: boolean };
type Pair = { classArmId: string; subjectId: string; className: string; armName: string; subjectName: string };
type Data = { manager: boolean; pairs: Pair[]; terms: { id: string; name: string; session: string; sessionId: string; startsOn: string; endsOn: string; sessionStartsOn: string; sessionEndsOn: string }[]; assessments: Assessment[]; pupils: { id: string; admissionNumber: string; firstName: string; middleName: string | null; lastName: string }[]; scores: { assessmentId: string; studentId: string; score: string }[] };

export function ScoreEntry({ campus }: { campus: string }) {
  const [data, setData] = useState<Data>({ manager: false, pairs: [], terms: [], assessments: [], pupils: [], scores: [] });
  const [pick, setPick] = useState({ termId: "", classArmId: "", subjectId: "" });
  const [ticked, setTicked] = useState<string[]>([]);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [paste, setPaste] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Assessment | null>(null);
  const base = `/api/portal/scores?campus=${encodeURIComponent(campus)}`;
  const latest = useRef(0);
  const [view, setView] = useState(false);
  const load = useCallback(async () => {
    const request = ++latest.current;
    const response = await fetch(`${base}&classArmId=${pick.classArmId}&subjectId=${pick.subjectId}`, { cache: "no-store" });
    const result = await response.json().catch(() => ({ error: "Could not load. Refresh the page." }));
    if (request !== latest.current) return; // a newer class or subject was picked
    if (response.ok) setData(result); else setMessage(result.error);
  }, [base, pick.classArmId, pick.subjectId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function send(body: object) {
    setBusy(true); setMessage("Saving…");
    try {
      const response = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      setMessage(response.ok ? "Saved." : result.error);
      if (response.ok) await load();
      return response.ok;
    } catch { setMessage("Not saved. Check your connection and try again."); return false; }
    finally { setBusy(false); }
  }
  function choose(change: Partial<typeof pick>) {
    if (Object.keys(edits).length && !confirm("Discard unsaved scores?")) return;
    setPick({ ...pick, ...change }); setEdits({}); setTicked([]); setMessage("");
  }

  const classes = [...new Map(data.pairs.map((p) => [p.classArmId, `${p.className} ${p.armName}`]))];
  const allSubjects = [...new Map(data.pairs.map((p) => [p.subjectId, p.subjectName]))];
  const available = data.assessments.filter((a) => a.active && a.termId === pick.termId && a.classArmIds.includes(pick.classArmId) && a.subjectIds.includes(pick.subjectId));
  const columns = available.filter((a) => ticked.includes(a.id));
  const saved = (key: string) => { const [s, a] = key.split("|"); const row = data.scores.find((x) => x.studentId === s && x.assessmentId === a); return row ? String(Number(row.score)) : ""; };
  const value = (key: string) => edits[key] ?? saved(key);
  const bad = (v: string, a: Assessment) => v !== "" && !(/^\d+(\.\d{1,2})?$/.test(v) && Number(v) <= Number(a.maxScore));

  function autoFill() {
    const rows = paste.replace(/[\r\n]+$/, "").split(/\r?\n/).map((line) => line.split("\t"));
    if (rows.length !== data.pupils.length || rows.some((r) => r.length !== columns.length)) return setMessage(`Paste exactly ${data.pupils.length} rows and ${columns.length} columns, in the same order as the list.`);
    const next = { ...edits };
    data.pupils.forEach((p, i) => columns.forEach((a, j) => { next[`${p.id}|${a.id}`] = rows[i][j].trim(); }));
    setEdits(next); setMessage("Filled. Check the scores, then press Submit.");
  }

  async function submit() {
    const cells = Object.entries(edits).filter(([key, v]) => v !== saved(key)).map(([key, score]) => ({ studentId: key.split("|")[0], assessmentId: key.split("|")[1], score }));
    const cleared = cells.filter((c) => c.score === "").length;
    if (cleared && !confirm(`Remove ${cleared} saved score(s)?`)) return;
    if (await send({ action: "save_scores", classArmId: pick.classArmId, subjectId: pick.subjectId, cells, reason })) setEdits({});
  }

  return (
    <div className="score-entry">
      <p className="no-print"><button type="button" aria-pressed={!view} onClick={() => setView(false)}>Add / edit scores</button> <button type="button" aria-pressed={view} onClick={() => setView(true)}>View records</button></p>
      <div className="form-grid">
        <label className="field"><span>Session and term</span><select value={pick.termId} onChange={(e) => choose({ termId: e.target.value })}><option value="">- select -</option>{data.terms.map((t) => <option key={t.id} value={t.id}>{t.session} · {t.name}</option>)}</select></label>
        <label className="field"><span>School class</span><select value={pick.classArmId} onChange={(e) => choose({ classArmId: e.target.value, subjectId: "" })}><option value="">- select -</option>{classes.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label className="field"><span>School subject</span><select value={pick.subjectId} onChange={(e) => choose({ subjectId: e.target.value })}><option value="">- select -</option>{data.pairs.filter((p) => p.classArmId === pick.classArmId).map((p) => <option key={p.subjectId} value={p.subjectId}>{p.subjectName}</option>)}</select></label>
      </div>

      {available.length > 0 && <fieldset><legend>Assessments</legend>
        <label><input type="checkbox" checked={columns.length === available.length} onChange={(e) => setTicked(e.target.checked ? available.map((a) => a.id) : [])} /> Check all</label>
        {available.map((a) => <label key={a.id}><input type="checkbox" checked={ticked.includes(a.id)} onChange={(e) => setTicked(e.target.checked ? [...ticked, a.id] : ticked.filter((id) => id !== a.id))} /> {a.name} ({Number(a.maxScore)})</label>)}
      </fieldset>}

      {view && columns.length > 0 && <>
        <table className="record-table"><thead><tr><th>S/N</th><th>Name of student</th>{columns.map((a) => <th key={a.id}>{a.name} ({Number(a.maxScore)})</th>)}</tr></thead>
          <tbody>{data.pupils.map((p, i) => <tr key={p.id}><td>{i + 1}</td><td>{[p.lastName, p.firstName, p.middleName].filter(Boolean).join(" ")}</td>{columns.map((a) => <td key={a.id}>{saved(`${p.id}|${a.id}`) || "-"}</td>)}</tr>)}</tbody></table>
        <p className="no-print"><button type="button" onClick={() => window.print()}>Print</button></p>
      </>}

      {!view && columns.length > 0 && <>
        <ScoreSheetIO pupils={data.pupils} columns={columns} saved={saved} onImport={(found) => setEdits((now) => ({ ...now, ...found }))} />
        <textarea rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste scores copied from Excel here" aria-label="Paste scores from Excel" />
        <p><button type="button" onClick={autoFill}>Auto Fill</button> <button type="button" onClick={() => { setEdits({}); setPaste(""); }}>Reset</button></p>
        <table className="score-table"><thead><tr><th>S/N</th><th>Name of student</th>{columns.map((a) => <th key={a.id}>{a.name} ({Number(a.maxScore)})</th>)}</tr></thead>
          <tbody>{data.pupils.map((p, i) => <tr key={p.id}><td>{i + 1}</td><td>{[p.lastName, p.firstName, p.middleName].filter(Boolean).join(" ")}<small> {p.admissionNumber}</small></td>
            {columns.map((a) => { const key = `${p.id}|${a.id}`; return <td key={a.id} data-label={`${a.name} (${Number(a.maxScore)})`}><input type="text" inputMode="decimal" autoComplete="off" aria-label={`${a.name} for ${p.firstName} ${p.lastName}`} aria-invalid={bad(value(key), a)} value={value(key)} onChange={(e) => setEdits({ ...edits, [key]: e.target.value })} /></td>; })}
          </tr>)}</tbody></table>
        <label className="field"><span>Purpose of edit (when changing saved scores)</span><input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} /></label>
        <button type="button" className="button button--burgundy" disabled={busy || !Object.keys(edits).length} onClick={() => void submit()}>Submit</button>
      </>}
      {message && <p role="status" className="score-status">{message}</p>}

      {data.manager && !view && <details><summary>Manage sessions and assessments</summary>
        <form onSubmit={(e) => { e.preventDefault(); void send({ action: "add_session", ...Object.fromEntries(new FormData(e.currentTarget)) }); }}>
          <input name="name" placeholder="Session, e.g. 2026/2027" required /> <input name="startsOn" type="date" aria-label="Session starts" required /> <input name="endsOn" type="date" aria-label="Session ends" required /> <button disabled={busy}>Add session</button>
        </form>
        {[...new Map(data.terms.map((t) => [t.sessionId, t])).values()].map((s) => <div key={s.sessionId}>
          <form onSubmit={(e) => { e.preventDefault(); void send({ action: "edit_session", id: s.sessionId, ...Object.fromEntries(new FormData(e.currentTarget)) }); }}>
            <input name="name" aria-label="Session name" defaultValue={s.session} required /> <input name="startsOn" type="date" aria-label={`${s.session} starts`} defaultValue={s.sessionStartsOn} required /> <input name="endsOn" type="date" aria-label={`${s.session} ends`} defaultValue={s.sessionEndsOn} required /> <button disabled={busy}>Save session</button> <button type="button" onClick={() => { if (confirm(`Delete session ${s.session}?`)) void send({ action: "delete_session", id: s.sessionId }); }}>Delete session</button>
          </form>
          {data.terms.filter((t) => t.sessionId === s.sessionId).map((t) => <form key={`${t.id}${t.startsOn}${t.endsOn}`} onSubmit={(e) => { e.preventDefault(); void send({ action: "edit_term", id: t.id, ...Object.fromEntries(new FormData(e.currentTarget)) }); }}>
            <span>{t.name}</span> <input name="startsOn" type="date" aria-label={`${t.name} starts`} defaultValue={t.startsOn} required /> <input name="endsOn" type="date" aria-label={`${t.name} ends`} defaultValue={t.endsOn} required /> <button disabled={busy}>Save term dates</button>
          </form>)}
        </div>)}
        <form key={editing?.id ?? "new"} onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await send({ action: "save_assessment", id: editing?.id, name: f.get("name"), maxScore: f.get("maxScore"), termId: f.get("termId"), classArmIds: f.getAll("classArmIds"), subjectIds: f.getAll("subjectIds") })) setEditing(null); }}>
          <h3>{editing ? `Edit ${editing.name}` : "New assessment"}</h3>
          <input name="name" placeholder="Name, e.g. CLASS WORK WEEK 1" defaultValue={editing?.name} required /> <input name="maxScore" type="number" min={1} step="0.01" placeholder="Maximum" defaultValue={editing ? Number(editing.maxScore) : ""} required />
          <select name="termId" aria-label="Term" defaultValue={editing?.termId ?? pick.termId} required>{data.terms.map((t) => <option key={t.id} value={t.id}>{t.session} · {t.name}</option>)}</select>
          <p>Hold Ctrl (or tap several) to choose classes and subjects.</p>
          <select name="classArmIds" aria-label="Classes" multiple size={6} defaultValue={editing?.classArmIds} required>{classes.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select><SelectAll />
          <select name="subjectIds" aria-label="Subjects" multiple size={6} defaultValue={editing?.subjectIds} required>{allSubjects.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select><SelectAll />
          <p><button disabled={busy}>Save assessment</button> {editing && <button type="button" onClick={() => setEditing(null)}>Cancel</button>}</p>
        </form>
        <ul>{data.assessments.map((a) => <li key={a.id}>{a.name} ({Number(a.maxScore)}) {a.active ? "" : "· off"} <button type="button" onClick={() => setEditing(a)}>Edit</button> <button type="button" onClick={() => void send({ action: "toggle_assessment", id: a.id })}>{a.active ? "Turn off" : "Turn on"}</button> <button type="button" onClick={() => { if (confirm(`Delete ${a.name}?`)) void send({ action: "delete_assessment", id: a.id }); }}>Delete</button></li>)}</ul>
      </details>}
    </div>
  );
}
