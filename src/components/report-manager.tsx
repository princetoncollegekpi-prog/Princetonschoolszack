"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ColumnSections } from "@/components/column-sections";
import { GradingEditor } from "@/components/grading-editor";
import { downloadCsv } from "@/lib/csv";
import { ReportSheet, type Card } from "@/components/report-sheet";
import { BEHAVIOURS, oneDecimal, ordinal, type Column, type Settings } from "@/lib/report";

type Type = { id: string; termId: string; name: string; heading: string; columns: Column[]; resumesOn: string | null };
type Data = { bands?: import("@/lib/report").Band[]; manager: boolean; terms: { id: string; name: string; session: string }[]; types: Type[]; settings: Settings; classes: { id: string; label: string }[]; assessments: { id: string; termId: string; name: string; maxScore: number }[]; cards: Card[]; notEntered: string[]; logoUrl?: string };
const EMPTY: Data = { manager: false, terms: [], types: [], settings: { motto: "", headHigh: "", headMid: "", headLow: "" }, classes: [], assessments: [], cards: [], notEntered: [] };
const LABELS: Record<string, string> = { draft: "Draft", submitted: "Submitted", approved: "Approved", published: "Published", rejected: "Returned" };
type Send = (body: object) => Promise<boolean>;

export function ReportManager({ campus }: { campus: string }) {
  const [data, setData] = useState(EMPTY);
  const [pick, setPick] = useState({ typeId: "", classArmId: "" });
  const [tab, setTab] = useState<"cards" | "broad" | "ledger" | "print">("cards");
  const [openId, setOpenId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);
  const base = `/api/portal/reports?campus=${encodeURIComponent(campus)}`;
  const load = useCallback(async () => {
    const request = ++latest.current;
    const response = await fetch(`${base}&typeId=${pick.typeId}&classArmId=${pick.classArmId}`, { cache: "no-store" });
    const result = await response.json().catch(() => ({ error: "Could not load. Refresh the page." }));
    if (request !== latest.current) return;
    if (response.ok) setData(result); else setMessage(result.error);
  }, [base, pick.typeId, pick.classArmId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const send: Send = async (body) => {
    setBusy(true); setMessage("Saving…");
    try {
      const response = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...pick, ...body }) });
      const result = await response.json();
      setMessage(response.ok ? result.message ?? (result.count ? `Done: ${result.count} card(s).` : "Saved.") : result.error);
      if (response.ok) await load();
      return response.ok;
    } catch { setMessage("Not saved. Check your connection and try again."); return false; }
    finally { setBusy(false); }
  };
  const choose = (change: Partial<typeof pick>) => { setPick({ ...pick, ...change }); setOpenId(""); setMessage(""); setData({ ...data, cards: [], notEntered: [] }); };
  const move = (action: string, cards: Card[]) => {
    const gaps = action === "submit" ? cards.filter((c) => c.data.missing.length || !c.teacherComment || Object.keys(c.ratings).length < BEHAVIOURS.length).length : 0;
    if (gaps && !confirm(`${gaps} card(s) have missing scores, ratings or comments. Missing scores count as 0. Submit anyway?`)) return;
    if ((action === "publish" || action === "return") && !confirm(`${action === "publish" ? "Publish" : "Return"} ${cards.length} card(s)?`)) return;
    void send({ action, studentIds: cards.map((c) => c.studentId) });
  };

  const current = data.cards.find((c) => c.studentId === openId);
  const columns = data.cards[0]?.data.columns ?? [];
  const subjectList = [...new Map(data.cards.flatMap((c) => c.data.rows.map((r) => [r.subjectId, r.subject] as const)))].sort((a, b) => a[1].localeCompare(b[1]));
  return (
    <div className="report-manager score-entry">
      <div className="form-grid no-print">
        <label className="field"><span>Name of report card</span><select value={pick.typeId} onChange={(e) => choose({ typeId: e.target.value })}><option value="">- select -</option>{data.types.map((t) => { const term = data.terms.find((x) => x.id === t.termId); return <option key={t.id} value={t.id}>{term?.session} · {term?.name} · {t.name}</option>; })}</select></label>
        <label className="field"><span>School class</span><select value={pick.classArmId} onChange={(e) => choose({ classArmId: e.target.value })}><option value="">- select -</option>{data.classes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
      </div>
      {!data.manager && !data.classes.length && <p>You are not the class teacher of any class, so there are no report cards for you to prepare.</p>}
      {message && <p role="status" className="score-status no-print">{message}</p>}
      {data.notEntered.length > 0 && <p className="report-warning no-print">No scores entered yet for: {data.notEntered.join(", ")}. These subjects are left off the cards.</p>}

      {data.cards.length > 0 && <>
        <p className="no-print">{([["cards", "Report cards"], ["broad", "Broad sheet"], ["ledger", "Ledger"], ["print", "All sheets"]] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => { setTab(key); setOpenId(""); }}>{label}</button>)}</p>

        {tab === "cards" && !current && <>
          <p><Steps cards={data.cards} manager={data.manager} busy={busy} move={move} /></p>
          <div className="sheet-scroll"><table className="record-table"><thead><tr><th>Name of student</th><th>Average</th><th>Position</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>{data.cards.map((c) => <tr key={c.studentId}><td>{c.data.name}</td><td>{c.data.rows.length ? oneDecimal(c.data.average) : "-"}</td><td>{c.data.position ? ordinal(c.data.position) : "-"}</td>
              <td>{LABELS[c.status]}{c.stale && " · scores changed since"}{c.data.missing.length > 0 && ` · ${c.data.missing.length} missing`}</td>
              <td><button type="button" onClick={() => { setOpenId(c.studentId); setMessage(""); }}>Open</button></td></tr>)}</tbody></table></div>
        </>}

        {tab === "cards" && current && <>
          <p className="no-print"><button type="button" onClick={() => setOpenId("")}>Back to class</button> <button type="button" onClick={() => window.print()}>Print</button> <Steps cards={[current]} manager={data.manager} busy={busy} move={move} /> <span>{LABELS[current.status]}</span></p>
          {current.stale && <p className="report-warning no-print">Scores have changed since this card was submitted. Return it and submit again to use the new scores.</p>}
          {current.data.missing.length > 0 && <p className="report-warning no-print">Missing (counted as 0): {current.data.missing.join("; ")}</p>}
          <CardForm key={`${current.studentId}${current.status}`} card={current} manager={data.manager} busy={busy} send={send} />
          <ReportSheet card={current} logoUrl={data.logoUrl} />
        </>}

        {(tab === "broad" || tab === "ledger" || tab === "print") && <p className="no-print"><button type="button" onClick={() => downloadCsv("results.csv", [["Admission no", "Name", "Subject", ...columns.map((c) => c.label), "Total", "Score", "Grade", "Position", "All arms", "GPA"], ...data.cards.flatMap((k) => k.data.rows.map((r) => [k.data.admissionNumber, k.data.name, r.subject, ...r.cols, r.total, r.score ?? r.total, r.grade, r.position, r.armsPosition ?? null, k.data.gpa ?? null]))])}>Download CSV</button> <button type="button" onClick={() => window.print()}>Print</button></p>}
        {tab === "print" && data.cards.filter((c) => c.data.rows.length).map((c) => <ReportSheet key={c.studentId} card={c} logoUrl={data.logoUrl} />)}
        {tab === "broad" && <div className="sheet-scroll"><table className="record-table"><thead><tr><th>Name</th>{subjectList.map(([id, name]) => <th key={id}>{name}</th>)}<th>Total</th><th>Average</th><th>Position</th></tr></thead>
          <tbody>{data.cards.map((c) => <tr key={c.studentId}><td>{c.data.name}</td>{subjectList.map(([id]) => <td key={id}>{c.data.rows.find((r) => r.subjectId === id)?.total ?? "-"}</td>)}<td>{c.data.total}</td><td>{c.data.rows.length ? oneDecimal(c.data.average) : "-"}</td><td>{c.data.position ? ordinal(c.data.position) : "-"}</td></tr>)}</tbody></table></div>}
        {tab === "ledger" && subjectList.map(([id, name]) => <div key={id} className="sheet-scroll"><h3>{name}</h3><table className="record-table"><thead><tr><th>Name</th>{columns.map((c) => <th key={c.label}>{c.label} ({c.max})</th>)}<th>Total</th><th>Grade</th><th>Position</th></tr></thead>
          <tbody>{data.cards.map((c) => { const r = c.data.rows.find((x) => x.subjectId === id); return r ? <tr key={c.studentId}><td>{c.data.name}</td>{r.cols.map((v, i) => <td key={i}>{v ?? "-"}</td>)}<td>{r.total}</td><td>{r.grade}</td><td>{ordinal(r.position)}</td></tr> : null; })}</tbody></table></div>)}
      </>}

      {data.manager && <Setup data={data} busy={busy} send={send} />}
    </div>
  );
}

const STEPS = [["submit", "Submit", ["draft", "rejected"]], ["approve", "Approve", ["submitted"]], ["publish", "Publish", ["approved"]], ["return", "Return for changes", ["submitted", "approved", "published"]]] as const;

function Steps({ cards, manager, busy, move }: { cards: Card[]; manager: boolean; busy: boolean; move: (action: string, cards: Card[]) => void }) {
  return <>{STEPS.filter(([action]) => action === "submit" || manager).map(([action, label, from]) => {
    const ready = cards.filter((c) => (from as readonly string[]).includes(c.status) && (action !== "submit" || c.data.rows.length));
    return ready.length ? <button key={action} type="button" disabled={busy} onClick={() => move(action, ready)}>{label}{cards.length > 1 ? ` (${ready.length})` : ""}</button> : null;
  })}</>;
}

function CardForm({ card, manager, busy, send }: { card: Card; manager: boolean; busy: boolean; send: Send }) {
  const [ratings, setRatings] = useState(card.ratings);
  const [comment, setComment] = useState(card.teacherComment);
  const [head, setHead] = useState(card.headManual ? card.headComment : "");
  const editable = card.status === "draft" || card.status === "rejected";
  return (
    <div className="no-print">
      {editable && <fieldset><legend>General behaviour (1 weak to 5 excellent)</legend>
        {BEHAVIOURS.map((b) => <label key={b}>{b} <select value={ratings[b] ?? ""} onChange={(e) => setRatings({ ...ratings, [b]: Number(e.target.value) })}><option value="">-</option>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></label>)}
      </fieldset>}
      {editable && <><label className="field"><span>Class teacher’s comment</span><textarea rows={2} maxLength={600} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
        <button type="button" disabled={busy} onClick={() => void send({ action: "save_card", studentId: card.studentId, ratings, teacherComment: comment })}>Save ratings and comment</button></>}
      {manager && card.status !== "published" && <><label className="field"><span>Head’s comment (leave empty to use the automatic one)</span><textarea rows={2} maxLength={600} value={head} onChange={(e) => setHead(e.target.value)} /></label>
        <button type="button" disabled={busy} onClick={() => void send({ action: "save_card", studentId: card.studentId, headComment: head })}>Save head’s comment</button></>}
    </div>
  );
}

const blank = (): Column => ({ label: "", max: 0, assessmentIds: [] });

function Setup({ data, busy, send }: { data: Data; busy: boolean; send: Send }) {
  const [form, setForm] = useState({ id: "", termId: "", name: "", heading: "", resumesOn: "", columns: [blank()] });
  const inTerm = data.assessments.filter((a) => a.termId === form.termId);
  const column = (i: number, change: Partial<Column>) => setForm({ ...form, columns: form.columns.map((c, j) => (j === i ? { ...c, ...change } : c)) });
  const midTerm = () => setForm({ ...form, name: form.name || "Mid-term", columns: [
    { label: "Test 1", max: 60, assessmentIds: inTerm.filter((a) => /^1st ca/i.test(a.name)).map((a) => a.id) },
    { label: "Month 1 total", max: 40, assessmentIds: inTerm.filter((a) => /(class|home) ?work (week ?)?[1-4]$/i.test(a.name)).map((a) => a.id) },
  ] });
  return (
    <details className="no-print"><summary>Set up report types and head comments</summary>
      <form onSubmit={(e) => { e.preventDefault(); void send({ action: "create_standard", session: new FormData(e.currentTarget).get("session") }); }}>
        <h3>Standard report cards for all three terms</h3>
        <p>Creates Mid-term, End of term, Mock (Grade 9 and 12) and Weekly assessment report cards for First, Second and Third Term, with their score columns.</p>
        <select name="session" aria-label="Session" required><option value="">- session -</option>{[...new Set(data.terms.map((t) => t.session))].reverse().map((s) => <option key={s}>{s}</option>)}</select>
        <button disabled={busy}>Create report cards</button>
      </form>
      {data.bands && <GradingEditor initial={data.bands} onSave={(bands) => void send({ action: "save_grading", bands })} />}
      <form onSubmit={async (e) => { e.preventDefault(); if (await send({ action: "save_type", ...form })) setForm({ ...form, id: "", name: "", columns: [blank()] }); }}>
        <h3>{form.id ? "Edit report type" : "New report type"}</h3>
        <select aria-label="Term" value={form.termId} onChange={(e) => setForm({ ...form, termId: e.target.value, columns: [blank()] })} required><option value="">- term -</option>{data.terms.map((t) => <option key={t.id} value={t.id}>{t.session} · {t.name}</option>)}</select>
        <input aria-label="Report name" placeholder="Name: Mid-term, Term, Mock, Weekly" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <input aria-label="Sheet heading" placeholder="Heading, e.g. JUNIOR SECONDARY SCHOOL REPORT SHEET" value={form.heading} onChange={(e) => setForm({ ...form, heading: e.target.value })} />
        <label>School resumes <input type="date" value={form.resumesOn} onChange={(e) => setForm({ ...form, resumesOn: e.target.value })} /></label>
        {form.termId && <p><button type="button" onClick={midTerm}>Fill in the mid-term layout</button></p>}
        {form.columns.map((c, i) => <fieldset key={i}><legend>Column {i + 1}</legend>
          <input aria-label={`Column ${i + 1} heading`} placeholder="Heading" value={c.label} onChange={(e) => column(i, { label: e.target.value })} />
          <input aria-label={`Column ${i + 1} marks`} inputMode="numeric" placeholder="Marks" value={c.max || ""} onChange={(e) => column(i, { max: Number(e.target.value) || 0 })} />
          <label><input type="checkbox" checked={c.counts !== false} onChange={(e) => column(i, { counts: e.target.checked })} /> Counts towards total</label>
          <label>Combine <select value={c.method ?? "total"} onChange={(e) => column(i, { method: e.target.value as Column["method"] })}><option value="total">Add all marks</option><option value="average">Average of percentages</option><option value="best">Best one</option></select></label>
          <label><input type="checkbox" checked={c.optional === true} onChange={(e) => column(i, { optional: e.target.checked })} /> Optional (blank is not flagged)</label>
          <ColumnSections column={c} assessments={inTerm} onChange={(change) => column(i, change)} />
          {!c.parts && inTerm.length > 0 && <label><input type="checkbox" checked={inTerm.every((a) => c.assessmentIds.includes(a.id))} onChange={(e) => column(i, { assessmentIds: e.target.checked ? inTerm.map((a) => a.id) : [] })} /> <b>Select all</b></label>}
          {!c.parts && inTerm.map((a) => <label key={a.id}><input type="checkbox" checked={c.assessmentIds.includes(a.id)} onChange={(e) => column(i, { assessmentIds: e.target.checked ? [...c.assessmentIds, a.id] : c.assessmentIds.filter((id) => id !== a.id) })} /> {a.name} ({a.maxScore})</label>)}
          {form.columns.length > 1 && <button type="button" onClick={() => setForm({ ...form, columns: form.columns.filter((_, j) => j !== i) })}>Remove column</button>}
        </fieldset>)}
        <p><button type="button" onClick={() => setForm({ ...form, columns: [...form.columns, blank()] })}>Add column</button> <button disabled={busy}>Save report type</button></p>
      </form>
      <ul>{data.types.map((t) => <li key={t.id}>{data.terms.find((x) => x.id === t.termId)?.name} · {t.name} <button type="button" onClick={() => setForm({ id: t.id, termId: t.termId, name: t.name, heading: t.heading, resumesOn: t.resumesOn ?? "", columns: t.columns })}>Edit</button> <button type="button" onClick={() => { if (confirm(`Delete ${t.name}?`)) void send({ action: "delete_type", id: t.id }); }}>Delete</button></li>)}</ul>
      <form key={JSON.stringify(data.settings)} onSubmit={(e) => { e.preventDefault(); void send({ action: "save_settings", ...Object.fromEntries(new FormData(e.currentTarget)) }); }}>
        <h3>Head’s comments and motto</h3><p>{"{name}"} is replaced by the pupil’s first name.</p>
        {([["headHigh", "Average 80 and above"], ["headMid", "Average 50 to 79.99"], ["headLow", "Average below 50"], ["motto", "Motto"]] as const).map(([key, label]) => <label key={key} className="field"><span>{label}</span><input name={key} defaultValue={data.settings[key]} /></label>)}
        <button disabled={busy}>Save comments</button>
      </form>
    </details>
  );
}
