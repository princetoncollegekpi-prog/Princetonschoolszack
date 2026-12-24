"use client";
import { useState } from "react";
import { downloadCsv, parseCsv } from "@/lib/csv";

type Props = {
  pupils: { id: string; admissionNumber: string; firstName: string; lastName: string }[];
  columns: { id: string; name: string; maxScore: string }[];
  saved: (key: string) => string;
  onImport: (edits: Record<string, string>) => void;
};

/** Spreadsheet template and import. Nothing is saved until the person checks the list and presses Submit. */
export function ScoreSheetIO({ pupils, columns, saved, onImport }: Props) {
  const [report, setReport] = useState<string[]>([]);
  const template = () => downloadCsv("scores.csv", [
    ["Admission no", "Name", ...columns.map((c) => c.name)],
    ...pupils.map((p) => [p.admissionNumber, `${p.lastName} ${p.firstName}`, ...columns.map((c) => saved(`${p.id}|${c.id}`))]),
  ]);
  async function read(file: File) {
    const [head = [], ...rows] = parseCsv(await file.text());
    const errors: string[] = [], notes: string[] = [], edits: Record<string, string> = {}, seen = new Set<string>();
    const at = columns.map((c) => head.findIndex((h) => h.toLowerCase() === c.name.toLowerCase()));
    if (head[0]?.toLowerCase() !== "admission no" || at.every((i) => i < 0)) return setReport(["This is not the template. Download it, fill it in and save it as CSV."]);
    head.slice(2).filter((h) => h && !columns.some((c) => c.name.toLowerCase() === h.toLowerCase())).forEach((h) => errors.push(`Column "${h}" is not one of the ticked assessments.`));
    for (const row of rows) {
      const pupil = pupils.find((p) => p.admissionNumber === row[0]);
      if (!pupil) { errors.push(`Unknown admission number: ${row[0]}`); continue; }
      if (seen.has(pupil.id)) { errors.push(`${row[0]} appears twice.`); continue; }
      seen.add(pupil.id);
      columns.forEach((c, i) => {
        const value = at[i] < 0 ? "" : row[at[i]] ?? "", key = `${pupil.id}|${c.id}`, old = saved(key);
        if (!value) { if (!old) notes.push(`Missing: ${row[0]} ${c.name}`); return; } // blank never erases a saved score
        if (!/^\d+(\.\d{1,2})?$/.test(value) || Number(value) > Number(c.maxScore)) errors.push(`${row[0]} ${c.name}: "${value}" is not 0 to ${Number(c.maxScore)}.`);
        else if (value !== old) { edits[key] = value; if (old) notes.push(`Will overwrite: ${row[0]} ${c.name}, ${old} → ${value}`); }
      });
    }
    if (errors.length) return setReport(["Nothing imported. Fix these first:", ...errors]);
    onImport(edits);
    setReport([`${Object.keys(edits).length} score(s) filled below. Check them, then press Submit.`, ...notes]);
  }
  return (
    <div className="no-print">
      <p><button type="button" onClick={template}>Download spreadsheet</button> <label>Upload completed CSV <input type="file" accept=".csv" onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = ""; }} /></label></p>
      {report.length > 0 && <ul style={{ maxHeight: 160, overflow: "auto" }}>{report.map((line, i) => <li key={i}>{line}</li>)}</ul>}
    </div>
  );
}
