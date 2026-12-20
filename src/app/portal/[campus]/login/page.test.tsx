import { beforeEach, describe, expect, it, vi } from "vitest";

const getCampusBySlug = vi.fn();
vi.mock("@/lib/default-campuses", () => ({ ensureDefaultCampuses: vi.fn(async () => []), getCampusBySlug: (slug: string) => getCampusBySlug(slug) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

import CampusLoginPage from "./page";

const visit = (campus: string) => CampusLoginPage({ params: Promise.resolve({ campus }), searchParams: Promise.resolve({}) });

beforeEach(() => getCampusBySlug.mockReset());

describe("/portal/[campus]/login", () => {
  it("sends a stale /portal/central/login link to the real Super Admin sign-in instead of a 404", async () => {
    await expect(visit("central")).rejects.toThrow("REDIRECT:/portal/super-admin/login");
    expect(getCampusBySlug).not.toHaveBeenCalled();
  });

  it("still returns 404 for a genuinely unknown or inactive campus", async () => {
    getCampusBySlug.mockResolvedValueOnce(undefined);
    await expect(visit("nowhere")).rejects.toThrow("NOT_FOUND");
    getCampusBySlug.mockResolvedValueOnce({ slug: "college", active: false });
    await expect(visit("college")).rejects.toThrow("NOT_FOUND");
  });

  it("renders the sign-in page for an active campus", async () => {
    getCampusBySlug.mockResolvedValueOnce({ slug: "college", name: "College", division: "college", active: true });
    await expect(visit("college")).resolves.toBeTruthy();
  });
});
