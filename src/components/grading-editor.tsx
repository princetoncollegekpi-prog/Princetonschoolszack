"use client";
import { useState } from "react";
import type { Band } from "@/lib/report";

export function GradingEditor({ initial, onSave }: { initial: Band[]; onSave: (bands: Band[]) => void }) {
  const [bands, setBands] = useState(initial);
  const set = (i: number, change: Partial<Band>) => setBands(bands.map((b, j) => (j === i ? { ...b, ...change } : b)));
  return (
    <details><summary>Grade boundaries and GPA</summary>
      <p>A score gets the highest grade whose lowest mark it reaches. GPA shows only when every grade has a point.</p>
      {bands.map((b, i) => <p key={i}>
        <input aria-label="Lowest mark" type="number" step="0.01" value={b.min} onChange={(e) => set(i, { min: Number(e.target.value) })} />
        <input aria-label="Grade" value={b.letter} onChange={(e) => set(i, { letter: e.target.value })} />
        <input aria-label="Remark" value={b.remark} onChange={(e) => set(i, { remark: e.target.value })} />
        <input aria-label="Grade point" type="number" step="0.01" placeholder="Point" value={b.point ?? ""} onChange={(e) => set(i, { point: e.target.value === "" ? null : Number(e.target.value) })} />
        <button type="button" onClick={() => setBands(bands.filter((_, j) => j !== i))}>Remove</button>
      </p>)}
      <p><button type="button" onClick={() => setBands([...bands, { min: 0, letter: "", remark: "", point: null }])}>Add grade</button> <button type="button" onClick={() => onSave(bands)}>Save grading</button></p>
    </details>
  );
}
