"use client";

import { useCallback, useEffect, useState } from "react";

type Arm = { id: string; label: string; total: number };
type Pupil = { id: string; admissionNumber: string; firstName: string; lastName: string };

export function ClassPromotion({ campus }: { campus: string }) {
  const [arms, setArms] = useState<Arm[]>([]);
  const [pupils, setPupils] = useState<Pupil[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [left, setLeft] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const url = `/api/portal/promotion?campus=${encodeURIComponent(campus)}`;
  const load = useCallback((arm: string) => fetch(`${url}&from=${arm}`, { cache: "no-store" }).then(async (r) => {
    const result = await r.json();
    if (r.ok) { setArms(result.arms); setPupils(result.pupils); } else setMessage(result.error);
  }).catch(() => setMessage("The classes could not be loaded.")), [url]);
  useEffect(() => { void load(from); }, [from, load]);

  const chosen = pupils.filter((p) => !left.includes(p.id));
  const name = (id: string) => (id === "graduated" ? "Graduated (leaving school)" : arms.find((a) => a.id === id)?.label ?? "");

  async function move(allowOccupied = false): Promise<void> {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ from, to, studentIds: chosen.map((p) => p.id), allowOccupied }) });
      const result = await response.json();
      if (result.needsConfirm && window.confirm(result.error)) return await move(true);
      if (!response.ok) { setMessage(result.error ?? "Nothing was moved."); return; }
      // A full reload so the register above shows the new classes.
      window.alert(`${result.moved} pupils moved to ${name(to)}.`);
      window.location.reload();
    } catch { setMessage("Nothing was moved. Check your connection."); }
    finally { setBusy(false); }
  }

  return (
    <section className="workspace-panel" style={{ marginTop: 14 }}>
      <h2>Promote a whole class</h2>
      <p>Start with the highest class, so two year groups are not mixed. Untick anyone who is repeating. Publish this term&apos;s report cards first. Graduated pupils can no longer sign in.</p>
      <div className="assignment-form">
        <label className="field"><span>Move from</span><select value={from} onChange={(e) => { setFrom(e.target.value); setLeft([]); setPupils([]); setMessage(""); }}><option value="">Choose a class</option>{arms.map((a) => <option key={a.id} value={a.id}>{a.label} ({a.total})</option>)}</select></label>
        <label className="field"><span>Move to</span><select value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose</option>{arms.filter((a) => a.id !== from).map((a) => <option key={a.id} value={a.id}>{a.label} ({a.total})</option>)}<option value="graduated">Graduated (leaving school)</option></select></label>
        <button type="button" className="button button--burgundy" disabled={busy || !from || !to || !chosen.length} onClick={() => { if (window.confirm(`Move ${chosen.length} pupils from ${name(from)} to ${name(to)}?`)) void move(); }}>{busy ? "Moving…" : `Move ${chosen.length} pupils`}</button>
      </div>
      {from && pupils.length > 0 && <label style={{ display: "block", padding: "4px 0" }}><input type="checkbox" checked={!pupils.some((p) => left.includes(p.id))} onChange={(e) => setLeft(e.target.checked ? [] : pupils.map((p) => p.id))} /> <b>Select all</b></label>}
      {from && pupils.map((p) => <label key={p.id} style={{ display: "block", padding: "4px 0" }}><input type="checkbox" checked={!left.includes(p.id)} onChange={(e) => setLeft((ids) => e.target.checked ? ids.filter((id) => id !== p.id) : [...ids, p.id])} /> {p.lastName}, {p.firstName} <small>{p.admissionNumber}</small></label>)}
      {message && <p className="form-error" role="alert">{message}</p>}
    </section>
  );
}
