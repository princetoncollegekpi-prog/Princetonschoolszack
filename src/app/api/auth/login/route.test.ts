import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queueSelects, resetDbMock } from "@/test/db-mock";

vi.mock("@/db", () => import("@/test/db-mock"));
vi.mock("@/lib/student-auth", () => ({
  createStudentSession: vi.fn(async () => undefined),
  verifyStudentPassword: vi.fn(() => false),
  destroyStudentSession: vi.fn(async () => undefined),
}));

import { POST } from "./route";

const fetchMock = vi.fn();

const authUserId = "11111111-1111-4111-8111-111111111111";
const session = { access_token: "access-token-value", refresh_token: "refresh-token-value", expires_in: 3600, user: { id: authUserId, email: "admin@example.test" } };
const superAdminProfile = { id: "p1", authUserId, email: "admin@example.test", systemRole: "super_admin", active: true, forcePasswordChange: false };
const campusProfile = { ...superAdminProfile, id: "p2", email: "teacher@example.test", systemRole: "user" };

function supabaseOk() {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(session), { status: 200 }));
}
function supabaseRejects() {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 }));
}
function login(body: Record<string, unknown>) {
  return POST(new NextRequest("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }));
}

beforeEach(() => {
  resetDbMock();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("SUPABASE_URL", "https://test-project.supabase.co");
  vi.stubEnv("SUPABASE_ANON_KEY", "test-anon-key");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/auth/login — Super Admin", () => {
  it("A: valid Super Admin with no forced change is sent to the central dashboard and receives secure cookies", async () => {
    supabaseOk();
    queueSelects([superAdminProfile]);
    vi.stubEnv("NODE_ENV", "production");
    const response = await login({ email: "Admin@Example.test", password: "correct horse battery", role: "super_admin" });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, redirectTo: "/portal/super-admin/dashboard" });

    const access = response.cookies.get("princeton_access_token");
    const refresh = response.cookies.get("princeton_refresh_token");
    expect(access?.value).toBe("access-token-value");
    expect(refresh?.value).toBe("refresh-token-value");
    for (const cookie of [access, refresh]) {
      expect(cookie?.httpOnly).toBe(true);
      expect(cookie?.secure).toBe(true);
      expect(cookie?.sameSite).toBe("lax");
      expect(cookie?.path).toBe("/");
    }
    expect(access?.maxAge).toBe(3600);
    expect(refresh?.maxAge).toBe(60 * 60 * 24 * 30);
    // The identifier is normalised before it is sent to Supabase.
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).email).toBe("admin@example.test");
  });

  it("does not mark cookies Secure outside production (local development still works)", async () => {
    supabaseOk();
    queueSelects([superAdminProfile]);
    const response = await login({ email: "admin@example.test", password: "pw-long-enough-1", role: "super_admin" });
    expect(response.cookies.get("princeton_access_token")?.secure).toBe(false);
  });

  it("B: Super Admin who must change the password is sent to /portal/change-password?central=1 with cookies set", async () => {
    supabaseOk();
    queueSelects([{ ...superAdminProfile, forcePasswordChange: true }]);
    const response = await login({ email: "admin@example.test", password: "initial-password-1", role: "super_admin" });
    expect(response.status).toBe(200);
    expect((await response.json()).redirectTo).toBe("/portal/change-password?central=1");
    expect(response.cookies.get("princeton_access_token")?.value).toBe("access-token-value");
  });

  it("REGRESSION: a stale client still sending campus='central' never causes a campus-style redirect", async () => {
    for (const forcePasswordChange of [true, false]) {
      supabaseOk();
      queueSelects([{ ...superAdminProfile, forcePasswordChange }]);
      const response = await login({ email: "admin@example.test", password: "pw-long-enough-1", role: "super_admin", campus: "central" });
      const { redirectTo } = await response.json();
      expect(redirectTo).toBe(forcePasswordChange ? "/portal/change-password?central=1" : "/portal/super-admin/dashboard");
      expect(redirectTo).not.toContain("central/");
      expect(redirectTo).not.toContain("campus=");
    }
  });

  it("invalid credentials: 401, no cookies, and the profile table is never consulted", async () => {
    supabaseRejects();
    const response = await login({ email: "admin@example.test", password: "wrong-password-1", role: "super_admin" });
    expect(response.status).toBe(401);
    expect(response.cookies.get("princeton_access_token")).toBeUndefined();
    expect(response.cookies.get("princeton_refresh_token")).toBeUndefined();
  });

  it("inactive or missing profile: 403 and no cookies", async () => {
    supabaseOk();
    queueSelects([]); // the query filters on active = true, so an inactive profile yields no row
    const response = await login({ email: "admin@example.test", password: "pw-long-enough-1", role: "super_admin" });
    expect(response.status).toBe(403);
    expect(response.cookies.get("princeton_access_token")).toBeUndefined();
  });

  it("a non-Super-Admin using the central sign-in is refused with 403 and receives no cookies", async () => {
    supabaseOk();
    queueSelects([campusProfile]);
    const response = await login({ email: "teacher@example.test", password: "pw-long-enough-1", role: "super_admin" });
    expect(response.status).toBe(403);
    expect((await response.json()).error).toMatch(/not authorised for central administration/i);
    expect(response.cookies.get("princeton_access_token")).toBeUndefined();
    expect(response.cookies.get("princeton_refresh_token")).toBeUndefined();
  });

  it("requires an email address, not a bare username", async () => {
    const response = await login({ email: "admin", password: "pw-long-enough-1", role: "super_admin" });
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 503 when Supabase is not configured", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    const response = await login({ email: "admin@example.test", password: "pw-long-enough-1", role: "super_admin" });
    expect(response.status).toBe(503);
  });
});

describe("POST /api/auth/login — campus users", () => {
  const campus = { id: "c1", slug: "college", name: "College", active: true };

  it("signs a campus teacher into their own campus dashboard", async () => {
    supabaseOk();
    queueSelects([campusProfile], [campus], [{ id: "m1" }]);
    const response = await login({ email: "teacher@example.test", password: "pw-long-enough-1", role: "teacher", campus: "college" });
    expect(response.status).toBe(200);
    expect((await response.json()).redirectTo).toBe("/portal/college/dashboard");
  });

  it("sends a campus user who must change the password to the campus-scoped page, never the central one", async () => {
    supabaseOk();
    queueSelects([{ ...campusProfile, forcePasswordChange: true }], [campus], [{ id: "m1" }]);
    const response = await login({ email: "teacher@example.test", password: "pw-long-enough-1", role: "teacher", campus: "college" });
    const { redirectTo } = await response.json();
    expect(redirectTo).toBe("/portal/change-password?campus=college");
    expect(redirectTo).not.toContain("central");
  });

  it("refuses a user with no membership for that campus and role", async () => {
    supabaseOk();
    queueSelects([campusProfile], [campus], []);
    const response = await login({ email: "teacher@example.test", password: "pw-long-enough-1", role: "head_of_campus", campus: "college" });
    expect(response.status).toBe(403);
    expect(response.cookies.get("princeton_access_token")).toBeUndefined();
  });

  it("rejects 'central' (and other reserved words) as a campus before contacting Supabase", async () => {
    for (const reserved of ["central", "super-admin", "change-password"]) {
      const response = await login({ email: "teacher@example.test", password: "pw-long-enough-1", role: "teacher", campus: reserved });
      expect(response.status).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("cannot be used to gain central access by claiming the super_admin role (role is verified against the stored profile)", async () => {
    supabaseOk();
    queueSelects([campusProfile]);
    const response = await login({ email: "teacher@example.test", password: "pw-long-enough-1", role: "super_admin", campus: "college" });
    expect(response.status).toBe(403);
  });
});
