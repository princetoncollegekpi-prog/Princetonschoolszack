/* eslint-disable @next/next/no-img-element */
import { SchoolCrest } from "@/components/school-crest";
import { BEHAVIOURS, grade, oneDecimal, ordinal, type Result } from "@/lib/report";

export type Card = {
  studentId: string; status: string; stale: boolean; ratings: Record<string, number>; teacherComment: string; headComment: string; headManual: boolean;
  data: Result & { name: string; admissionNumber: string; photo: string | null; className: string; numberInClass: number; classTeacher: string; heading: string; title: string; columns: { label: string; max: number }[]; resumes: string | null; school: string; address: string; motto: string; autoHead: string };
};

const show = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** The printed sheet, laid out like the school's existing report card. */
export function ReportSheet({ card, logoUrl }: { card: Card; logoUrl?: string }) {
  const d = card.data;
  const [letter, remark] = grade(d.average);
  return (
    <article className="sheet">
      {card.status !== "published" && <p className="sheet-draft">{card.status === "approved" ? "Approved, not yet published" : "Not yet approved"}</p>}
      <header>
        <div><SchoolCrest logoUrl={logoUrl} className="sheet-logo" /><h2>{d.school}</h2><p>{d.address}</p></div>
        {d.photo ? <img className="sheet-photo" src={d.photo} alt={d.name} /> : <span className="sheet-photo">No photo</span>}
      </header>
      <p className="sheet-band">{d.heading}</p>
      <div className="sheet-facts">
        <p>Name : {d.name}</p><p>Class : {d.className}</p><p>Number in class : {d.numberInClass}</p>
        <p>{d.title}</p><p>Average score : {d.rows.length ? oneDecimal(d.average) : "-"}</p><p>Position : {d.position ? `${ordinal(d.position)} out of ${d.ranked}` : "-"}</p>
        <p>Number of subjects taken : {d.rows.length}</p><p>Admission no : {d.admissionNumber}</p><p>School resumes : {d.resumes ? show(d.resumes) : "-"}</p>
      </div>
      <p className="sheet-line">Class teacher : {d.classTeacher || "-"}</p>
      <div className="sheet-scroll"><table>
        <thead><tr><th>Academic subjects</th>{d.columns.map((c) => <th key={c.label}>{c.label} ({c.max} mks)</th>)}<th>Total</th><th>Class avg</th><th>Grade</th><th>Position</th><th>Remarks</th></tr></thead>
        <tbody>{d.rows.map((r) => <tr key={r.subjectId}><td>{r.subject}</td>{r.cols.map((v, i) => <td key={i}>{v ?? "-"}</td>)}<td>{r.total}</td><td>{r.classAvg}</td><td>{r.grade}</td><td>{ordinal(r.position)} out of {r.takers}</td><td>{r.remark}</td></tr>)}</tbody>
      </table></div>
      <p className="sheet-band">Total : {d.total} / {d.max}</p>
      {d.rows.length > 0 && <p className="sheet-band">Percentage : {oneDecimal(d.average)}% , Grade : {letter} - {remark}</p>}
      <p className="sheet-band">Key to rating<br /><b>0 - 49 (F)</b> · 50 - 59 (D) · 60 - 69 (C) · 70 - 79 (B) · 80 - 89 (A) · 90 - 100 (A*)</p>
      <div className="sheet-behaviour">
        <table><thead><tr><th>(Affective) General behaviour</th>{[1, 2, 3, 4, 5].map((n) => <th key={n}>{n}</th>)}</tr></thead>
          <tbody>{BEHAVIOURS.map((b) => <tr key={b}><td>{b}</td>{[1, 2, 3, 4, 5].map((n) => <td key={n}>{card.ratings[b] === n ? "●" : "○"}</td>)}</tr>)}</tbody></table>
        <p>Key to ratings<br />5 Excellent<br />4 Very Good<br />3 Good<br />2 Fair<br />1 Weak</p>
      </div>
      <p className="sheet-line">Class teacher’s comment : {card.teacherComment}</p>
      <p className="sheet-line">Head’s comment : {card.headComment}</p>
      <p className="sheet-motto">{d.motto}</p>
    </article>
  );
}
