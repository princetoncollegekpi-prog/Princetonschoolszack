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
    check(report.columns.reduce((sum, c) => sum + c.max, 0)).toBe(100);
    for (const name of report.columns.flatMap((c) => c.from)) check(STANDARD_ASSESSMENTS.map((a) => a.name)).toContain(name);
  }
});
test_("mock classes are Grade 9 and 12 only", () => {
  for (const name of ["Grade 9 A", "Grade 12 Science", "JSS 3 A", "JSS3 Gold", "SS 3 Art", "SSS3 B", "Basic 9 A", "Year 12 A"]) check(isMockClass(name), name).toBe(true);
  for (const name of ["Grade 1 A", "Grade 2 A", "JSS 1 A", "SS 2 B", "Primary 3 A", "Nursery 3 A", "Grade 10 A"]) check(isMockClass(name), name).toBe(false);
});
