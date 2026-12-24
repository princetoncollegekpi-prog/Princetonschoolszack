"use client";
import type { Column, Part } from "@/lib/report";

/** Splits one report column into sections, each rescaled to the marks the administrator gives it. */
export function ColumnSections({ column, assessments, onChange }: { column: Column; assessments: { id: string; name: string }[]; onChange: (change: Partial<Column>) => void }) {
  const parts = column.parts ?? [];
  const save = (next: Part[]) => onChange(next.length ? { parts: next, max: next.reduce((s, p) => s + p.marks, 0), assessmentIds: [...new Set(next.flatMap((p) => p.assessmentIds))] } : { parts: undefined });
  const set = (i: number, change: Partial<Part>) => save(parts.map((p, j) => (j === i ? { ...p, ...change } : p)));
  return (
    <div>
      {parts.map((p, i) => <fieldset key={i}><legend>Section {i + 1}</legend>
        <input aria-label="Section name" placeholder="e.g. CW and HW weeks 1-4" value={p.label} onChange={(e) => set(i, { label: e.target.value })} />
        <label>Counts as <input type="number" min={1} step="0.01" value={p.marks} onChange={(e) => set(i, { marks: Number(e.target.value) })} /> marks</label>
        <label><input type="checkbox" checked={p.onlyEntered === true} onChange={(e) => set(i, { onlyEntered: e.target.checked })} /> Only count what the class has entered</label>
        <label><input type="checkbox" checked={assessments.length > 0 && assessments.every((a) => p.assessmentIds.includes(a.id))} onChange={(e) => set(i, { assessmentIds: e.target.checked ? assessments.map((a) => a.id) : [] })} /> <strong>Select all</strong></label>
        {assessments.map((a) => <label key={a.id}><input type="checkbox" checked={p.assessmentIds.includes(a.id)} onChange={(e) => set(i, { assessmentIds: e.target.checked ? [...p.assessmentIds, a.id] : p.assessmentIds.filter((id) => id !== a.id) })} /> {a.name}</label>)}
        <button type="button" onClick={() => save(parts.filter((_, j) => j !== i))}>Remove section</button>
      </fieldset>)}
      <button type="button" onClick={() => save([...parts, { label: "", marks: 40, assessmentIds: [] }])}>Add section</button>
      {parts.length > 0 && <p>Column total: {column.max} marks. The sections replace the single tick list.</p>}
    </div>
  );
}
