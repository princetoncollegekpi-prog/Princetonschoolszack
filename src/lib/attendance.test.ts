import { describe, expect, it } from "vitest";
import { isDate, schoolToday, totals } from "./attendance";

describe("attendance", () => {
  it("uses the Lagos date, not the UTC date", () => {
    expect(schoolToday(new Date("2026-12-21T23:30:00Z"))).toBe("2026-12-22");
  });
  it("rejects dates that do not exist", () => {
    expect(isDate("2026-02-28")).toBe(true);
    expect(isDate("2026-02-30")).toBe(false);
    expect(isDate("22/12/2026")).toBe(false);
  });
  it("counts each status", () => {
    expect(totals([{ status: "present" }, { status: "present" }, { status: "late" }])).toEqual({ present: 2, absent: 0, late: 1, excused: 0 });
  });
});
