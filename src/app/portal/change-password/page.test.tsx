import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PasswordChangeForm } from "@/components/password-change-form";
import { postLoginRedirect } from "@/lib/portal-routes";

type Who = "none" | "super" | "campus";
const state = { who: "none" as Who };

const getPortalIdentity = vi.fn(async (options: { campusSlug?: string; expectedRole?: string } = {}) => {
  // Mirrors the real helper's contract (verified in portal-auth.test.ts).
  // The only campus that exists in these tests is "college"; "central" is not a campus, so a lookup for it finds nothing.
  if (state.who === "super") {
    if (options.expectedRole && options.expectedRole !== "super_admin") return null;
    if (options.campusSlug && options.campusSlug !== "college") return null;
    return { profile: { systemRole: "super_admin" } };
  }
  if (state.who === "campus") return options.campusSlug === "college" && !options.expectedRole ? { profile: { systemRole: "user" } } : null;
  return null;
});
vi.mock("@/lib/portal-auth", () => ({ getPortalIdentity: (options?: { campusSlug?: string; expectedRole?: string }) => getPortalIdentity(options) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

import ChangePasswordPage from "./page";

function findForm(node: ReactNode): ReactElement<{ redirectTo: string }> | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findForm(child);
      if (found) return found;
    }
    return null;
  }
  const element = node as ReactElement<{ children?: ReactNode; redirectTo: string }>;
  if (element.type === PasswordChangeForm) return element;
  return findForm(element.props?.children);
}

async function visit(query: { campus?: string; central?: string }): Promise<{ redirect?: string; renderedRedirectTo?: string }> {
  try {
    const tree = await ChangePasswordPage({ searchParams: Promise.resolve(query) });
    const form = findForm(tree);
    if (!form) throw new Error("PasswordChangeForm was not rendered");
    return { renderedRedirectTo: form.props.redirectTo };
  } catch (error) {
    const match = error instanceof Error ? /^REDIRECT:(.*)$/.exec(error.message) : null;
    if (match) return { redirect: match[1] };
    throw error;
  }
}

beforeEach(() => {
  state.who = "none";
  getPortalIdentity.mockClear();
});

describe("/portal/change-password", () => {
  it("B: renders for the Super Admin using the exact URL the login API now issues, and returns to the central dashboard afterwards", async () => {
    state.who = "super";
    const url = new URL(postLoginRedirect({ role: "super_admin", campusSlug: "central", forcePasswordChange: true }), "http://localhost");
    expect(url.pathname).toBe("/portal/change-password");
    const result = await visit({ campus: url.searchParams.get("campus") ?? undefined, central: url.searchParams.get("central") ?? undefined });
    expect(result).toEqual({ renderedRedirectTo: "/portal/super-admin/dashboard" });
  });

  it("REGRESSION: the OLD login URL (?campus=central&central=1) no longer 404s for the Super Admin", async () => {
    state.who = "super";
    expect(await visit({ campus: "central", central: "1" })).toEqual({ renderedRedirectTo: "/portal/super-admin/dashboard" });
  });

  it("renders for the Super Admin with no parameters at all", async () => {
    state.who = "super";
    expect(await visit({})).toEqual({ renderedRedirectTo: "/portal/super-admin/dashboard" });
  });

  it("sends an unauthenticated visitor to the Super Admin login for central requests — NOT /portal/central/login", async () => {
    expect(await visit({ central: "1" })).toEqual({ redirect: "/portal/super-admin/login" });
    expect(await visit({ campus: "central", central: "1" })).toEqual({ redirect: "/portal/super-admin/login" });
  });

  it("treats ?campus=central as no campus at all, so it can never build /portal/central/login", async () => {
    expect(await visit({ campus: "central" })).toEqual({ redirect: "/portal" });
  });

  it("an ordinary campus user cannot reach the central flow by adding ?central=1", async () => {
    state.who = "campus";
    expect(await visit({ campus: "college", central: "1" })).toEqual({ redirect: "/portal/super-admin/login" });
    expect(await visit({ central: "1" })).toEqual({ redirect: "/portal/super-admin/login" });
    // Only the super_admin identity was ever requested for those visits.
    for (const [options] of getPortalIdentity.mock.calls) expect(options).toEqual({ expectedRole: "super_admin" });
  });

  it("lets an ordinary campus user change their own password and returns them to their campus", async () => {
    state.who = "campus";
    expect(await visit({ campus: "college" })).toEqual({ renderedRedirectTo: "/portal/college/dashboard" });
  });

  it("sends a campus visitor without access to that campus's own login page", async () => {
    state.who = "none";
    expect(await visit({ campus: "college" })).toEqual({ redirect: "/portal/college/login" });
  });

  it("sends an unauthenticated visitor with no hints to the portal selection page", async () => {
    expect(await visit({})).toEqual({ redirect: "/portal" });
  });

  it("10: never redirects to /portal/central/* for any user and any query combination", async () => {
    const queries = [{}, { central: "1" }, { central: "0" }, { campus: "central" }, { campus: "central", central: "1" }, { campus: "college" }, { campus: "college", central: "1" }];
    for (const who of ["none", "super", "campus"] as const)
      for (const query of queries) {
        state.who = who;
        const result = await visit(query);
        expect(result.redirect ?? "").not.toMatch(/^\/portal\/central/);
        expect(result.renderedRedirectTo ?? "").not.toMatch(/^\/portal\/central/);
      }
  });
});
