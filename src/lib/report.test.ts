import { describe, expect, it } from "vitest";
import { compute, grade, headComment, oneDecimal, ordinal, DEFAULT_SETTINGS } from "./report";

const weeks = Array.from({ length: 8 }, (_, i) => `w${i}`);
const assessment = (id: string, maxScore: number) => ({ id, name: id, maxScore, classArmIds: ["c"], subjectIds: ["m", "i"] });
const input = {
  classArmId: "c",
  columns: [{ label: "TEST 1", max: 60, assessmentIds: ["ca"] }, { label: "MONTH 1", max: 40, assessmentIds: weeks }],
  pupils: [{ id: "a" }, { id: "b" }, { id: "none" }],
  subjects: [{ id: "m", name: "Maths" }, { id: "i", name: "Igbo" }],
  assessments: [assessment("ca", 60), ...weeks.map((w) => assessment(w, 10))],
  scores: [
    { studentId: "a", subjectId: "m", assessmentId: "ca", score: 53 },
    ...weeks.map((w, i) => ({ studentId: "a", subjectId: "m", assessmentId: w, score: i ? 9 : 10 })),
    { studentId: "b", subjectId: "m", assessmentId: "ca", score: 34 },
    { studentId: "b", subjectId: "i", assessmentId: "ca", score: 30 },
  ],
};

describe("report calculations", () => {
  it("grades without rounding up", () => {
    expect([49.99, 50, 69.5, 89.5, 90].map((n) => grade(n)[0])).toEqual(["F", "D", "C", "A", "A*"]);
    expect(oneDecimal(79.96)).toBe(79.9);
    expect([1, 2, 3, 11, 21].map(ordinal)).toEqual(["1st", "2nd", "3rd", "11th", "21st"]);
  });
  it("halves the eight month scores and ranks only subject takers", () => {
    const { results } = compute(input);
    const a = results.get("a")!, b = results.get("b")!;
    expect(a.rows[0].cols).toEqual([53, 36.5]);
    expect(a.rows[0]).toMatchObject({ total: 89.5, grade: "A", position: 1, takers: 2, classAvg: 61.8 });
    expect(b.rows.find((r) => r.subject === "Igbo")).toMatchObject({ position: 1, takers: 1, cols: [30, null] });
    expect(b.missing).toContain("Maths: w0");
    expect(a).toMatchObject({ position: 1, ranked: 2 });
    expect(results.get("none")).toMatchObject({ position: null, rows: [] });
  });
  it("picks the head comment by average band", () => {
    expect(headComment(80, "Ada", DEFAULT_SETTINGS)).toContain("very well");
    expect(headComment(79.99, "Ada", DEFAULT_SETTINGS)).toContain("fair");
    expect(headComment(49.99, "Ada", DEFAULT_SETTINGS)).toContain("harder");
  });
});

import { isMockClass, STANDARD_ASSESSMENTS, STANDARD_REPORTS } from "@/lib/report";
import { expect as check, it as test_ } from "vitest";

test_("standard report cards add up to 100 and use known assessments", () => {
  for (const report of STANDARD_REPORTS) {
    check([90, 100, 300]).toContain(report.columns.reduce((sum, c) => sum + ("counts" in c && c.counts === false ? 0 : c.max), 0));
    for (const name of report.columns.flatMap((c) => c.from)) check(STANDARD_ASSESSMENTS.map((a) => a.name)).toContain(name);
  }
});
test_("mock classes are Grade 9 and 12 only", () => {
  for (const name of ["Grade 9 A", "Grade 12 Science", "JSS 3 A", "JSS3 Gold", "SS 3 Art", "SSS3 B", "Basic 9 A", "Year 12 A"]) check(isMockClass(name), name).toBe(true);
  for (const name of ["Grade 1 A", "Grade 2 A", "JSS 1 A", "SS 2 B", "Primary 3 A", "Nursery 3 A", "Grade 10 A"]) check(isMockClass(name), name).toBe(false);
});

it("matches the school's mock sheet (CA1 + CA2 + mock average)", () => {
  const col = (label: string, max: number, id: string, counts = true) => ({ label, max, assessmentIds: [id], counts });
  const { results } = compute({ ...input, pupils: [{ id: "a" }], subjects: [{ id: "m", name: "Agric" }],
    columns: [col("CA1", 100, "w0"), col("CA2", 100, "w1"), col("Mock total", 200, "ca", false), col("Mock avg", 100, "ca")],
    assessments: [assessment("w0", 100), assessment("w1", 100), assessment("ca", 100)],
    scores: ([["w0", 94], ["w1", 95], ["ca", 80]] as const).map(([assessmentId, score]) => ({ studentId: "a", subjectId: "m", assessmentId, score })) });
  expect(results.get("a")!.rows[0]).toMatchObject({ cols: [94, 95, 160, 80], total: 269, score: 89.67, grade: "A" });
});

it("uses custom boundaries, GPA and column methods", () => {
  const bands = [{ min: 75, letter: "P", remark: "Pass", point: 4 }, { min: 0, letter: "N", remark: "No", point: 0 }];
  const { results } = compute({ ...input, bands, columns: [{ label: "Best", max: 100, assessmentIds: ["w0", "w1"], method: "best" }] });
  expect(results.get("a")!.rows[0]).toMatchObject({ total: 100, grade: "P" });
  expect(results.get("a")!.gpa).toBe(4);
});

it("counts CW and HW (80) as 40 beside a 60 mark CA test, and drops an unused practical", () => {
  const ids = ["w0", "w1", "w2"];
  const { results } = compute({ ...input, pupils: [{ id: "a" }], subjects: [{ id: "m", name: "Maths" }],
    columns: [{ label: "CA1", max: 100, assessmentIds: ["w0", "w1"], parts: [{ label: "Work", marks: 40, assessmentIds: ["w0"] }, { label: "Test", marks: 60, assessmentIds: ["w1"] }] },
      { label: "Exam", max: 100, assessmentIds: ["ca", "w2"], parts: [{ label: "CBT", marks: 80, assessmentIds: ["ca"] }, { label: "Practical", marks: 20, assessmentIds: ["w2"], onlyEntered: true }] }],
    assessments: [...ids.map((id, i) => assessment(id, [80, 60, 20][i])), assessment("ca", 80)],
    scores: ([["w0", 80], ["w1", 30], ["ca", 60]] as const).map(([assessmentId, score]) => ({ studentId: "a", subjectId: "m", assessmentId, score })) });
  expect(results.get("a")!.rows[0].cols).toEqual([70, 75]);
});
