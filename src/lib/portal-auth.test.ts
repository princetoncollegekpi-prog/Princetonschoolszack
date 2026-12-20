import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, pendingSelects, queueSelects, resetDbMock } from "@/test/db-mock";

vi.mock("@/db", () => import("@/test/db-mock"));

const cookieJar = { value: undefined as string | undefined };
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "princeton_access_token" && cookieJar.value ? { name, value: cookieJar.value } : undefined) }),
}));

import { getPortalIdentity } from "./portal-auth";

const fetchMock = vi.fn();
const authUserId = "22222222-2222-4222-8222-222222222222";
const superAdmin = { id: "p1", authUserId, systemRole: "super_admin", active: true, forcePasswordChange: false };
const teacher = { id: "p2", authUserId, systemRole: "user", active: true, forcePasswordChange: false };
const college = { id: "c1", slug: "college", name: "College", active: true };

function validSession() {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: authUserId, email: "x@example.test" }), { status: 200 }));
}

beforeEach(() => {
  resetDbMock();
  fetchMock.mockReset();
  cookieJar.value = "access-token";
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("SUPABASE_URL", "https://test-project.supabase.co");
  vi.stubEnv("SUPABASE_ANON_KEY", "test-anon-key");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("getPortalIdentity", () => {
  it("returns null when there is no access cookie (unauthenticated)", async () => {
    cookieJar.value = undefined;
    expect(await getPortalIdentity({ expectedRole: "super_admin" })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns null when Supabase rejects the token (expired or forged)", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 401 }));
    expect(await getPortalIdentity({ expectedRole: "super_admin" })).toBeNull();
    expect(db.select).not.toHaveBeenCalled();
  });

  it("returns null when Supabase is unreachable", async () => {
    fetchMock.mockRejectedValueOnce(new Error("network down"));
    expect(await getPortalIdentity({ expectedRole: "super_admin" })).toBeNull();
  });

  it("returns the Super Admin identity when the role is expected", async () => {
    validSession();
    queueSelects([superAdmin]);
    const identity = await getPortalIdentity({ expectedRole: "super_admin" });
    expect(identity?.role).toBe("super_admin");
    expect(identity?.campus).toBeNull();
    expect(identity?.accessToken).toBe("access-token");
  });

  it("returns null for an inactive or missing profile", async () => {
    validSession();
    queueSelects([]);
    expect(await getPortalIdentity({ expectedRole: "super_admin" })).toBeNull();
  });

  it("DENIES a campus user who asks for the super_admin role — without even looking up a campus", async () => {
    validSession();
    queueSelects([teacher], [college], [{ role: "head_of_campus" }]);
    expect(await getPortalIdentity({ expectedRole: "super_admin" })).toBeNull();
    expect(pendingSelects()).toBe(2); // only the profile query ran
  });

  it("DENIES a campus user who supplies a campus slug together with the super_admin expectation", async () => {
    validSession();
    queueSelects([teacher], [college], [{ role: "head_of_campus" }]);
    expect(await getPortalIdentity({ expectedRole: "super_admin", campusSlug: "college" })).toBeNull();
  });

  it("returns null for a campus user who names no campus (so they never pass a central-style check)", async () => {
    validSession();
    queueSelects([teacher]);
    expect(await getPortalIdentity({})).toBeNull();
  });

  it("returns the campus identity for a user with an active membership", async () => {
    validSession();
    queueSelects([teacher], [college], [{ role: "teacher" }]);
    const identity = await getPortalIdentity({ campusSlug: "college" });
    expect(identity?.role).toBe("teacher");
    expect(identity?.campus?.slug).toBe("college");
  });

  it("returns null for a campus user without a membership in that campus", async () => {
    validSession();
    queueSelects([teacher], [college], []);
    expect(await getPortalIdentity({ campusSlug: "college" })).toBeNull();
  });

  it("documents why 'central' must never be used as a campus slug: even the Super Admin gets null for it", async () => {
    validSession();
    queueSelects([superAdmin], []); // no campus has the slug "central"
    expect(await getPortalIdentity({ campusSlug: "central" })).toBeNull();
  });
});
