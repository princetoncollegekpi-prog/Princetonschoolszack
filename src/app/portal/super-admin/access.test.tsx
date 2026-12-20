import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDbMock } from "@/test/db-mock";

vi.mock("@/db", () => import("@/test/db-mock"));

type Who = "none" | "super" | "super-must-change" | "campus";
const state = { who: "none" as Who };

const getPortalIdentity = vi.fn(async (options: { campusSlug?: string; expectedRole?: string } = {}) => {
  // Same contract as the real helper: only a Super Admin passes an expectedRole of super_admin.
  if (options.expectedRole !== "super_admin") return null;
  if (state.who === "super") return { profile: { systemRole: "super_admin", forcePasswordChange: false }, campus: null, role: "super_admin" };
  if (state.who === "super-must-change") return { profile: { systemRole: "super_admin", forcePasswordChange: true }, campus: null, role: "super_admin" };
  return null; // unauthenticated visitors and every campus role (teacher, parent, student, campus admin ...)
});
vi.mock("@/lib/portal-auth", () => ({ getPortalIdentity: (options?: { campusSlug?: string; expectedRole?: string }) => getPortalIdentity(options) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

import SuperAdminCampusesPage from "./campuses/page";
import SuperAdminDashboardPage from "./dashboard/page";
import SuperAdminLanSyncPage from "./lan-sync/page";

const pages = [
  ["/portal/super-admin/dashboard", SuperAdminDashboardPage],
  ["/portal/super-admin/campuses", SuperAdminCampusesPage],
  ["/portal/super-admin/lan-sync", SuperAdminLanSyncPage],
] as const;

async function redirectOf(page: () => Promise<unknown>) {
  try {
    await page();
  } catch (error) {
    const match = error instanceof Error ? /^REDIRECT:(.*)$/.exec(error.message) : null;
    if (match) return match[1];
    throw error;
  }
  return null;
}

beforeEach(() => {
  resetDbMock();
  getPortalIdentity.mockClear();
});

describe.each(pages)("%s", (_path, Page) => {
  it("C: redirects an unauthenticated visitor to /portal/super-admin/login", async () => {
    state.who = "none";
    expect(await redirectOf(Page)).toBe("/portal/super-admin/login");
  });

  it("D: denies an ordinary campus user (teacher, parent, student, campus admin) and sends them to the Super Admin login", async () => {
    state.who = "campus";
    expect(await redirectOf(Page)).toBe("/portal/super-admin/login");
  });

  it("asks for the super_admin role explicitly, so URL or parameter tricks cannot substitute for it", async () => {
    state.who = "campus";
    await redirectOf(Page);
    expect(getPortalIdentity).toHaveBeenCalledWith({ expectedRole: "super_admin" });
  });

  it("sends a Super Admin who still has a forced password change to /portal/change-password?central=1", async () => {
    state.who = "super-must-change";
    expect(await redirectOf(Page)).toBe("/portal/change-password?central=1");
  });
});

describe("Super Admin dashboard", () => {
  it("A: loads for a Super Admin with no forced password change (no redirect)", async () => {
    state.who = "super";
    expect(await redirectOf(SuperAdminDashboardPage)).toBeNull();
  });
});
