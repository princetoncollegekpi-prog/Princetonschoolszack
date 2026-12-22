import { describe, expect, it } from "vitest";
import {
  CENTRAL_CHANGE_PASSWORD_PATH,
  SUPER_ADMIN_DASHBOARD_PATH,
  SUPER_ADMIN_LOGIN_PATH,
  campusChangePasswordPath,
  campusDashboardPath,
  campusLoginPath,
  decideChangePasswordRoute,
  isReservedCampusSlug,
  parseCampusSlug,
  postLoginRedirect,
} from "./portal-routes";

describe("route constants", () => {
  it("use the documented Super Admin paths", () => {
    expect(SUPER_ADMIN_LOGIN_PATH).toBe("/portal/super-admin/login");
    expect(SUPER_ADMIN_DASHBOARD_PATH).toBe("/portal/super-admin/dashboard");
    expect(CENTRAL_CHANGE_PASSWORD_PATH).toBe("/portal/change-password?central=1");
  });
});

describe("parseCampusSlug", () => {
  it("accepts real campus slugs", () => {
    for (const slug of ["nursery", "primary", "college", "annex-2"]) expect(parseCampusSlug(slug)).toBe(slug);
  });

  it("rejects 'central' and every other reserved word so they can never become campus URLs", () => {
    for (const slug of ["central", "super-admin", "change-password", "forgot-password", "reset-password", "student"]) {
      expect(parseCampusSlug(slug)).toBeUndefined();
      expect(isReservedCampusSlug(slug)).toBe(true);
    }
    expect(isReservedCampusSlug("CENTRAL")).toBe(true);
  });

  it("rejects malformed values", () => {
    for (const value of [undefined, null, 42, "", "a", "UPPER", "has space", "../etc", "x".repeat(81)]) expect(parseCampusSlug(value)).toBeUndefined();
  });
});

describe("postLoginRedirect", () => {
  it("Super Admin without forced change goes to the dashboard regardless of any campus value", () => {
    expect(postLoginRedirect({ role: "super_admin", campusSlug: "central", forcePasswordChange: false })).toBe("/portal/super-admin/dashboard");
    expect(postLoginRedirect({ role: "super_admin", campusSlug: "", forcePasswordChange: false })).toBe("/portal/super-admin/dashboard");
  });

  it("Super Admin with forced change goes to the central change-password page with no campus parameter", () => {
    expect(postLoginRedirect({ role: "super_admin", campusSlug: "central", forcePasswordChange: true })).toBe("/portal/change-password?central=1");
  });

  it("campus users stay inside their campus", () => {
    expect(postLoginRedirect({ role: "teacher", campusSlug: "college", forcePasswordChange: false })).toBe("/portal/college/dashboard");
    expect(postLoginRedirect({ role: "teacher", campusSlug: "college", forcePasswordChange: true })).toBe("/portal/change-password?campus=college");
    expect(campusLoginPath("college")).toBe("/portal/college/login");
    expect(campusDashboardPath("college")).toBe("/portal/college/dashboard");
    expect(campusChangePasswordPath("college")).toBe("/portal/change-password?campus=college");
  });
});

describe("decideChangePasswordRoute", () => {
  it("renders for the Super Admin and returns them to the central dashboard, ignoring query hints", () => {
    for (const centralRequested of [true, false]) {
      expect(decideChangePasswordRoute({ centralRequested, campus: undefined, isSuperAdmin: true, hasCampusAccess: false })).toEqual({ action: "render", redirectTo: SUPER_ADMIN_DASHBOARD_PATH });
      expect(decideChangePasswordRoute({ centralRequested, campus: "college", isSuperAdmin: true, hasCampusAccess: false })).toEqual({ action: "render", redirectTo: SUPER_ADMIN_DASHBOARD_PATH });
    }
  });

  it("never lets ?central=1 grant anything to a non-Super-Admin", () => {
    expect(decideChangePasswordRoute({ centralRequested: true, campus: "college", isSuperAdmin: false, hasCampusAccess: true })).toEqual({ action: "redirect", to: SUPER_ADMIN_LOGIN_PATH });
    expect(decideChangePasswordRoute({ centralRequested: true, campus: undefined, isSuperAdmin: false, hasCampusAccess: false })).toEqual({ action: "redirect", to: SUPER_ADMIN_LOGIN_PATH });
  });

  it("handles ordinary campus users", () => {
    expect(decideChangePasswordRoute({ centralRequested: false, campus: "college", isSuperAdmin: false, hasCampusAccess: true })).toEqual({ action: "render", redirectTo: "/portal/college/dashboard" });
    expect(decideChangePasswordRoute({ centralRequested: false, campus: "college", isSuperAdmin: false, hasCampusAccess: false })).toEqual({ action: "redirect", to: "/portal/college/login" });
    expect(decideChangePasswordRoute({ centralRequested: false, campus: undefined, isSuperAdmin: false, hasCampusAccess: false })).toEqual({ action: "redirect", to: "/portal" });
  });

  it("never produces a /portal/central URL for any combination of inputs", () => {
    const campuses = [undefined, parseCampusSlug("central"), parseCampusSlug("college")];
    for (const centralRequested of [true, false])
      for (const campus of campuses)
        for (const isSuperAdmin of [true, false])
          for (const hasCampusAccess of [true, false]) {
            const decision = decideChangePasswordRoute({ centralRequested, campus, isSuperAdmin, hasCampusAccess });
            const target = decision.action === "redirect" ? decision.to : decision.redirectTo;
            expect(target.startsWith("/portal/central")).toBe(false);
          }
    for (const role of ["super_admin", "teacher", "head_of_campus"])
      for (const forcePasswordChange of [true, false])
        expect(postLoginRedirect({ role, campusSlug: role === "super_admin" ? "central" : "college", forcePasswordChange }).startsWith("/portal/central")).toBe(false);
  });
});

describe("parent sign-in", () => {
  it("lands on their children, after the first password change if needed", () => {
    expect(postLoginRedirect({ role: "parent", campusSlug: "college", forcePasswordChange: false })).toBe("/portal/college/dashboard/children");
    expect(postLoginRedirect({ role: "parent", campusSlug: "college", forcePasswordChange: true })).toBe("/portal/change-password?campus=college");
  });
});
