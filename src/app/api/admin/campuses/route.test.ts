import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, resetDbMock } from "@/test/db-mock";

vi.mock("@/db", () => import("@/test/db-mock"));
const getPortalIdentity = vi.fn();
vi.mock("@/lib/portal-auth", () => ({ getPortalIdentity: (...args: unknown[]) => getPortalIdentity(...args) }));

import { POST } from "./route";

const payload = (slug: string) => ({ slug, name: "Test Campus", division: "primary" });
const post = (body: unknown) => POST(new NextRequest("http://localhost/api/admin/campuses", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }));

beforeEach(() => {
  resetDbMock();
  getPortalIdentity.mockReset();
});

describe("POST /api/admin/campuses", () => {
  it("is closed to anyone who is not the Super Admin", async () => {
    getPortalIdentity.mockResolvedValue(null);
    expect((await post(payload("annex"))).status).toBe(403);
    expect(getPortalIdentity).toHaveBeenCalledWith({ expectedRole: "super_admin" });
  });

  it("refuses reserved slugs such as 'central' that would shadow portal routes", async () => {
    getPortalIdentity.mockResolvedValue({ profile: { id: "p1", forcePasswordChange: false } });
    for (const slug of ["central", "super-admin", "change-password", "student"]) {
      const response = await post(payload(slug));
      expect(response.status).toBe(422);
      expect((await response.json()).error).toMatch(/reserved/i);
    }
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it("still accepts an ordinary slug", async () => {
    getPortalIdentity.mockResolvedValue({ profile: { id: "p1", forcePasswordChange: false } });
    db.transaction.mockResolvedValueOnce({ id: "c9", slug: "annex" });
    expect((await post(payload("annex"))).status).toBe(201);
  });
});
