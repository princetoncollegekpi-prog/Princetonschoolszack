import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const destroyStudentSession = vi.fn(async () => undefined);
vi.mock("@/lib/student-auth", () => ({ destroyStudentSession: () => destroyStudentSession() }));
vi.mock("@/db", () => import("@/test/db-mock"));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

import { POST } from "./route";

const fetchMock = vi.fn();
const logout = (withCookie = true) =>
  POST(new NextRequest("http://localhost/api/auth/logout", { method: "POST", headers: withCookie ? { cookie: "princeton_access_token=access-token-value; princeton_refresh_token=refresh-token-value" } : {} }));

beforeEach(() => {
  fetchMock.mockReset();
  destroyStudentSession.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("SUPABASE_URL", "https://test-project.supabase.co");
  vi.stubEnv("SUPABASE_ANON_KEY", "test-anon-key");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/auth/logout", () => {
  it("revokes the Supabase session and expires both cookies with the same attributes they were set with", async () => {
    vi.stubEnv("NODE_ENV", "production");
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const response = await logout();
    expect(response.status).toBe(200);
    expect(fetchMock.mock.calls[0][0]).toBe("https://test-project.supabase.co/auth/v1/logout");
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer access-token-value");
    for (const name of ["princeton_access_token", "princeton_refresh_token"]) {
      const cookie = response.cookies.get(name);
      expect(cookie?.value).toBe("");
      expect(cookie?.maxAge).toBe(0);
      expect(cookie?.httpOnly).toBe(true);
      expect(cookie?.secure).toBe(true);
      expect(cookie?.sameSite).toBe("lax");
      expect(cookie?.path).toBe("/");
    }
    expect(destroyStudentSession).toHaveBeenCalledTimes(1);
  });

  it("still clears the cookies when Supabase cannot be reached", async () => {
    fetchMock.mockRejectedValueOnce(new Error("network down"));
    const response = await logout();
    expect(response.status).toBe(200);
    expect(response.cookies.get("princeton_access_token")?.maxAge).toBe(0);
    expect(response.cookies.get("princeton_refresh_token")?.maxAge).toBe(0);
  });

  it("is harmless when nobody is signed in", async () => {
    const response = await logout(false);
    expect(response.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
