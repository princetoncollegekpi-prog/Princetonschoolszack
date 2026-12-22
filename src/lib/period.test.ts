import { describe, expect, it } from "vitest";
import { currentPeriod } from "./period";

const base = { session: "2026/2027", sessionStartsOn: "2026-09-01", sessionEndsOn: "2027-07-31" };
const terms = [
  { ...base, term: "First Term", startsOn: "2026-09-07", endsOn: "2026-12-18" },
  { ...base, term: "Second Term", startsOn: "2027-01-11", endsOn: "2027-04-02" },
];

describe("current period", () => {
  it("uses the term dates, holidays included", () => {
    expect(currentPeriod(terms, "2026-12-22")).toBe("2026/2027 - First Term");
    expect(currentPeriod(terms, "2027-01-11")).toBe("2026/2027 - Second Term");
  });
  it("does not guess a term when dates are unset", () => {
    expect(currentPeriod([{ ...base, term: "First Term", startsOn: base.sessionStartsOn, endsOn: base.sessionEndsOn }], "2026-10-01")).toBe("2026/2027");
  });
});
