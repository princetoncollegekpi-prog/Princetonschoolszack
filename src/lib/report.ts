export const BEHAVIOURS = ["Punctuality", "Attendance", "Carrying Out Assignment", "Neatness", "Politeness", "Honesty", "Self-control", "Relationship With Others", "Sense Of Responsibility", "Obedience", "Organizational Ability"];

export const DEFAULT_SETTINGS = {
  motto: "The Spirit of Achievement...",
  headHigh: "{name} has done very well. Keep it up.",
  headMid: "A fair performance. {name} can do better with more effort.",
  headLow: "{name} needs to work much harder.",
};
export type Settings = typeof DEFAULT_SETTINGS;

/** No rounding up: 89.5 is an A, not an A*. */
export function grade(score: number): [string, string] {
  if (score >= 90) return ["A*", "EXCELLENT"];
  if (score >= 80) return ["A", "VERY GOOD"];
  if (score >= 70) return ["B", "GOOD"];
  if (score >= 60) return ["C", "CREDIT"];
  if (score >= 50) return ["D", "PASS"];
  return ["F", "FAIL"];
}

export function headComment(average: number, firstName: string, s: Settings) {
  return (average >= 80 ? s.headHigh : average >= 50 ? s.headMid : s.headLow).replaceAll("{name}", firstName);
}

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
/** Cuts to one decimal place without rounding up. */
export const oneDecimal = (n: number) => Math.floor(n * 10 + 1e-7) / 10;
const clean = (n: number, places: number) => Math.round((n + Number.EPSILON) * 10 ** places) / 10 ** places;
const rank = (value: number, all: number[]) => 1 + all.filter((v) => v > value).length;

export type Column = { label: string; max: number; assessmentIds: string[] };
export type Input = {
  classArmId: string;
  columns: Column[];
  pupils: { id: string }[];
  subjects: { id: string; name: string }[];
  assessments: { id: string; name: string; maxScore: number; classArmIds: string[]; subjectIds: string[] }[];
  scores: { assessmentId: string; studentId: string; subjectId: string; score: number }[];
};
export type Row = { subjectId: string; subject: string; cols: (number | null)[]; total: number; classAvg: number; grade: string; remark: string; position: number; takers: number };
export type Result = { rows: Row[]; total: number; max: number; average: number; position: number | null; ranked: number; missing: string[] };

/** A pupil "takes" a subject when at least one score for it exists. Blank scores inside a taken subject count as 0 and are listed in `missing`. */
export function compute({ classArmId, columns, pupils, subjects, assessments, scores }: Input) {
  const found = new Map(scores.map((s) => [`${s.studentId}|${s.subjectId}|${s.assessmentId}`, s.score]));
  const results = new Map<string, Result>(pupils.map((p) => [p.id, { rows: [], total: 0, max: 0, average: 0, position: null, ranked: 0, missing: [] }]));
  const notEntered: string[] = [];
  for (const subject of subjects) {
    const parts = columns.map((c) => assessments.filter((a) => c.assessmentIds.includes(a.id) && a.classArmIds.includes(classArmId) && a.subjectIds.includes(subject.id)));
    if (!parts.some((p) => p.length)) continue;
    const takers = pupils.filter((p) => parts.flat().some((a) => found.has(`${p.id}|${subject.id}|${a.id}`)));
    if (!takers.length) { notEntered.push(subject.name); continue; }
    const lines = takers.map((p) => {
      const result = results.get(p.id)!;
      const cols = columns.map((column, i) => {
        let got = 0, outOf = 0, entered = 0;
        for (const a of parts[i]) {
          const score = found.get(`${p.id}|${subject.id}|${a.id}`);
          outOf += a.maxScore;
          if (score === undefined) result.missing.push(`${subject.name}: ${a.name}`);
          else { got += score; entered++; }
        }
        if (!parts[i].length) result.missing.push(`${subject.name}: no assessment for ${column.label}`);
        return entered ? clean((got / outOf) * column.max, 2) : null;
      });
      return { result, cols, total: clean(cols.reduce<number>((sum, v) => sum + (v ?? 0), 0), 2) };
    });
    const totals = lines.map((l) => l.total);
    const classAvg = clean(totals.reduce((a, b) => a + b, 0) / totals.length, 1);
    for (const line of lines) {
      const [letter, remark] = grade(line.total);
      line.result.rows.push({ subjectId: subject.id, subject: subject.name, cols: line.cols, total: line.total, classAvg, grade: letter, remark, position: rank(line.total, totals), takers: lines.length });
    }
  }
  const ranked = [...results.values()].filter((r) => r.rows.length);
  for (const r of ranked) {
    r.total = clean(r.rows.reduce((sum, row) => sum + row.total, 0), 2);
    r.max = r.rows.length * 100;
    r.average = clean(r.total / r.rows.length, 6);
  }
  for (const r of ranked) { r.position = rank(r.average, ranked.map((x) => x.average)); r.ranked = ranked.length; }
  return { results, notEntered };
}
