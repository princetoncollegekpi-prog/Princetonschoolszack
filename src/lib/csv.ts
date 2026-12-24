/** Small CSV reader and writer; the files open directly in Excel and Google Sheets. */
export function parseCsv(text: string) {
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false;
  const t = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (quoted) { if (ch === '"' && t[i + 1] === '"') { cell += ch; i++; } else if (ch === '"') quoted = false; else cell += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === "," || ch === "\n") { row.push(cell.trim()); cell = ""; if (ch === "\n") { rows.push(row); row = []; } }
    else cell += ch;
  }
  if (cell || row.length) rows.push([...row, cell.trim()]);
  return rows.filter((r) => r.some(Boolean));
}

export function downloadCsv(name: string, rows: (string | number | null)[][]) {
  // A leading quote stops Excel running a cell as a formula.
  const safe = (v: string | number | null) => `"${String(v ?? "").replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\uFEFF" + rows.map((r) => r.map(safe).join(",")).join("\r\n")], { type: "text/csv" }));
  link.download = name; link.click(); URL.revokeObjectURL(link.href);
}
