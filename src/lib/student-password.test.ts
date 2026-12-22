import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => import("@/test/db-mock"));
import { generateStudentPassword } from "./student-auth";

describe("generateStudentPassword", () => {
  it("is the admission year plus three digits", () => {
    expect(generateStudentPassword("2024-09-09")).toMatch(/^2024\d{3}$/);
    expect(generateStudentPassword(null)).toMatch(/^\d{7}$/);
  });
});
