export const BEHAVIOURS = ["Punctuality", "Attendance", "Carrying Out Assignment", "Neatness", "Politeness", "Honesty", "Self-control", "Relationship With Others", "Sense Of Responsibility", "Obedience", "Organizational Ability"];

export const DEFAULT_SETTINGS = {
  motto: "The Spirit of Achievement...",
  headHigh: "{name} has done very well. Keep it up.",
  headMid: "A fair performance. {name} can do better with more effort.",
  headLow: "{name} needs to work much harder.",
};
export type Settings = typeof DEFAULT_SETTINGS;

/** No rounding up: 89.5 is an A, not an A*. */
export type Band = { min: number; letter: string; remark: string; point: number | null };
export const DEFAULT_BANDS: Band[] = ([[90, "A*", "EXCELLENT"], [80, "A", "VERY GOOD"], [70, "B", "GOOD"], [60, "C", "CREDIT"], [50, "D", "PASS"], [0, "F", "FAIL"]] as const).map(([min, letter, remark]) => ({ min, letter, remark, point: null }));
const band = (score: number, bands: Band[]) => [...bands].sort((a, b) => b.min - a.min).find((b) => score >= b.min) ?? bands[0];
export function grade(score: number, bands = DEFAULT_BANDS): [string, string] {
  const b = band(score, bands);
  return [b.letter, b.remark];
}

export function headComment(average: number, firstName: string, s: Settings) {
  return (average >= 80 ? s.headHigh : average >= 50 ? s.headMid : s.headLow).replaceAll("{name}", firstName);
}

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
/** Cuts to one decimal place without rounding up. */
export const oneDecimal = (n: number) => Math.floor(n * 10 + 1e-7) / 10;
const clean = (n: number, places: number) => Math.round((n + Number.EPSILON) * 10 ** places) / 10 ** places;
const rank = (value: number, all: number[]) => 1 + all.filter((v) => v > value).length;

export type Column = { label: string; max: number; assessmentIds: string[]; counts?: boolean; method?: "total" | "average" | "best"; optional?: boolean; parts?: Part[] };
export type Part = { label: string; marks: number; assessmentIds: string[]; onlyEntered?: boolean };
export type Input = {
  classArmId: string;
  columns: Column[];
  bands?: Band[];
  pupils: { id: string }[];
  subjects: { id: string; name: string }[];
  assessments: { id: string; name: string; maxScore: number; classArmIds: string[]; subjectIds: string[] }[];
  scores: { assessmentId: string; studentId: string; subjectId: string; score: number }[];
};
export type Row = { subjectId: string; subject: string; cols: (number | null)[]; total: number; score: number; classAvg: number; classHigh: number; grade: string; remark: string; position: number; takers: number; armsPosition?: number; armsTakers?: number; armsAverage?: number };
export type Result = { rows: Row[]; total: number; max: number; average: number; position: number | null; ranked: number; missing: string[]; gpa?: number | null; armsPosition?: number; armsRanked?: number };

/** A pupil "takes" a subject when at least one score for it exists. Blank scores inside a taken subject count as 0 and are listed in `missing`. */
export function compute({ classArmId, columns, pupils, subjects, assessments, scores, bands = DEFAULT_BANDS }: Input) {
  const found = new Map(scores.map((s) => [`${s.studentId}|${s.subjectId}|${s.assessmentId}`, s.score]));
  const results = new Map<string, Result>(pupils.map((p) => [p.id, { rows: [], total: 0, max: 0, average: 0, position: null, ranked: 0, missing: [] }]));
  const notEntered: string[] = [];
  for (const subject of subjects) {
    const outOf = columns.reduce((sum, c) => sum + (c.counts === false ? 0 : c.max), 0);
    const has = (id: string) => pupils.some((p) => found.has(`${p.id}|${subject.id}|${id}`));
    // Each column is one or more sections. A section with nothing to count drops out and the rest are rescaled.
    const parts = columns.map((c) => (c.parts ?? [{ label: c.label, marks: c.max, assessmentIds: c.assessmentIds, onlyEntered: false }]).map((part) => ({
      ...part,
      list: assessments.filter((a) => part.assessmentIds.includes(a.id) && a.classArmIds.includes(classArmId) && a.subjectIds.includes(subject.id) && (!part.onlyEntered || has(a.id))),
    })));
    const all = parts.flat().flatMap((part) => part.list);
    if (!columns.some((c) => assessments.some((a) => c.assessmentIds.includes(a.id) && a.classArmIds.includes(classArmId) && a.subjectIds.includes(subject.id)))) continue;
    const takers = pupils.filter((p) => all.some((a) => found.has(`${p.id}|${subject.id}|${a.id}`)));
    if (!takers.length) { notEntered.push(subject.name); continue; }
    const lines = takers.map((p) => {
      const result = results.get(p.id)!;
      const cols = columns.map((column, i) => {
        let sum = 0, marks = 0, entered = 0;
        for (const part of parts[i]) {
          if (!part.list.length) {
            if (!part.onlyEntered && !column.optional) result.missing.push(`${subject.name}: no assessment for ${part.label || column.label}`);
            continue;
          }
          let got = 0, outOf = 0;
          const shares: number[] = [];
          for (const a of part.list) {
            const score = found.get(`${p.id}|${subject.id}|${a.id}`);
            outOf += a.maxScore;
            if (score === undefined) { if (!column.optional) result.missing.push(`${subject.name}: ${a.name}`); shares.push(0); }
            else { got += score; entered++; shares.push(score / a.maxScore); }
          }
          const share = column.method === "best" ? Math.max(...shares) : column.method === "average" ? shares.reduce((a, b) => a + b, 0) / shares.length : got / outOf;
          sum += share * part.marks; marks += part.marks;
        }
        if (!marks && !column.optional) result.missing.push(`${subject.name}: nothing entered for ${column.label}`);
        return entered ? clean((sum / marks) * column.max, 2) : null;
      });
      // Display-only columns (counts: false) never enter the total.
      const total = clean(cols.reduce<number>((sum, v, i) => sum + (columns[i].counts === false ? 0 : v ?? 0), 0), 2);
      // Above 100 marks (e.g. CA1 + CA2 + Mock = 300) the subject is graded on its percentage.
      return { result, cols, total, score: outOf > 100 ? clean((total / outOf) * 100, 2) : total };
    });
    const totals = lines.map((l) => l.score);
    const classHigh = Math.max(...totals);
    const classAvg = clean(totals.reduce((a, b) => a + b, 0) / totals.length, 1);
    for (const line of lines) {
      const [letter, remark] = grade(line.score, bands);
      line.result.rows.push({ subjectId: subject.id, subject: subject.name, cols: line.cols, total: line.total, score: line.score, classAvg, classHigh, grade: letter, remark, position: rank(line.score, totals), takers: lines.length });
    }
  }
  const ranked = [...results.values()].filter((r) => r.rows.length);
  for (const r of ranked) {
    r.total = clean(r.rows.reduce((sum, row) => sum + row.score, 0), 2);
    r.max = r.rows.length * 100;
    r.average = clean(r.total / r.rows.length, 6);
  }
  for (const r of ranked) {
    const points = r.rows.map((row) => band(row.score, bands).point);
    r.gpa = points.every((p) => p !== null) ? clean(points.reduce<number>((a, p) => a + (p ?? 0), 0) / points.length, 2) : null;
  }
  for (const r of ranked) { r.position = rank(r.average, ranked.map((x) => x.average)); r.ranked = ranked.length; }
  return { results, notEntered };
}

/** Mock exams are for Grade 9 (JSS 3) and Grade 12 (SS 3) classes only. */
export const isMockClass = (name: string) => /\b(grade|year|basic)\s*(9|12)\b|\bj\.?\s?s\.?\s?(s\.?)?\s?3\b|\bs\.?\s?s\.?\s?(s\.?)?\s?3\b/i.test(name);
export const isMockReport = (name: string) => name.trim().toLowerCase().startsWith("mock");

const weeks = [1, 2, 3, 4, 5].map((n) => `Week ${n}`);
const cwhw = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((n) => [`CW WK${n}`, `HW WK${n}`]);
export const STANDARD_ASSESSMENTS = [
  ...cwhw.map((name) => ({ name, maxScore: 10, mock: false })),
  ...([["CA Test 1", 60], ["CA Test 2", 60], ["Exam CBT", 40], ["Exam Theory", 40], ["Exam Practical", 20]] as const).map(([name, maxScore]) => ({ name, maxScore, mock: false })),
  ...([["Mock 1", 100], ["Mock 2", 100], ["Mock 200", 200]] as const).map(([name, maxScore]) => ({ name, maxScore, mock: true })),
  ...weeks.map((name) => ({ name, maxScore: 20, mock: false })),
  { name: "Mid-term Test", maxScore: 60, mock: false },
  { name: "Examination", maxScore: 60, mock: false },
  { name: "Mock Examination", maxScore: 100, mock: true },
];
type PresetPart = { label: string; marks: number; from: string[]; onlyEntered?: boolean };
type Preset = { name: string; columns: { label: string; max: number; from: string[]; counts?: boolean; parts?: PresetPart[] }[] };
const section = (label: string, marks: number, from: string[], onlyEntered = false) => ({ label, marks, from, onlyEntered });
const column = (label: string, parts: PresetPart[]) => ({ label, parts, max: parts.reduce((s, p) => s + p.marks, 0), from: parts.flatMap((p) => p.from) });
// Weeks 1-4 are cwhw 0-7 (80 marks, counted as 40); weeks 5-8 are cwhw 8-15.
const ca1 = column("CA1", [section("CW and HW weeks 1-4", 40, cwhw.slice(0, 8)), section("1st CA test", 60, ["CA Test 1"])]);
const ca2 = column("CA2", [section("CW and HW weeks 5-8", 40, cwhw.slice(8)), section("2nd CA test", 60, ["CA Test 2"])]);
export const STANDARD_REPORTS: Preset[] = [
  // The school's weekly sheet: the first nine (CW1 to CW5) make TOTAL; the other seven are shown only.
  { name: "Weekly CW/HW", columns: cwhw.map((name, i) => ({ label: name, max: 10, from: [name], counts: i < 9 })) },
  { name: "Term (CA1, CA2 & exam)", columns: [ca1, ca2, column("Exam", [section("CBT", 40, ["Exam CBT"]), section("Theory", 40, ["Exam Theory"]), section("Practical", 20, ["Exam Practical"], true)])] },
  { name: "Mock term (CA1, CA2 & mock)", columns: [ca1, ca2, column("Mock", [section("Mock", 100, ["Mock 1", "Mock 2", "Mock 200"], true)])] },
  { name: "Mid-term", columns: [{ label: "Test", max: 60, from: ["Mid-term Test"] }, { label: "Weekly work", max: 40, from: weeks.slice(0, 4) }] },
  { name: "End of term", columns: [{ label: "Weekly work", max: 20, from: weeks }, { label: "Mid-term", max: 20, from: ["Mid-term Test"] }, { label: "Exam", max: 60, from: ["Examination"] }] },
  { name: "Mock (Grade 9 & 12)", columns: [{ label: "Mock exam", max: 100, from: ["Mock Examination"] }] },
  { name: "Weekly assessment", columns: weeks.map((week) => ({ label: week, max: 20, from: [week] })) },
];

/** Positions across every arm of a class: each result is computed in its own arm, then ranked together. */
export function rankAcross(own: Result, all: Result[]) {
  const taken = all.filter((r) => r.rows.length);
  return {
    ...own,
    armsPosition: own.rows.length ? rank(own.average, taken.map((r) => r.average)) : undefined,
    armsRanked: taken.length,
    rows: own.rows.map((row) => {
      const scores = taken.flatMap((r) => r.rows.filter((x) => x.subjectId === row.subjectId).map((x) => x.score));
      return { ...row, armsPosition: rank(row.score, scores), armsTakers: scores.length, armsAverage: clean(scores.reduce((a, b) => a + b, 0) / scores.length, 1) };
    }),
  };
}
