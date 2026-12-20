import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { profiles } from "@/db/schema";
import { resetDbMock, updateCalls } from "@/test/db-mock";

vi.mock("@/db", () => import("@/test/db-mock"));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

import { POST } from "./route";

const fetchMock = vi.fn();
const authUserId = "33333333-3333-4333-8333-333333333333";
const goodPassword = "a-brand-new-passphrase";

function request(body: unknown, withCookie = true) {
  return new NextRequest("http://localhost/api/auth/change-password", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "Content-Type": "application/json", ...(withCookie ? { cookie: "princeton_access_token=access-token-value" } : {}) },
  });
}
const userLookupOk = () => fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: authUserId }), { status: 200 }));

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

describe("POST /api/auth/change-password", () => {
  it("rejects an unauthenticated request (no session cookie) and touches neither Supabase nor the database", async () => {
    const response = await POST(request({ password: goodPassword }, false));
    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(updateCalls).toHaveLength(0);
  });

  it("rejects malformed JSON and too-short passwords", async () => {
    expect((await POST(request("{not json"))).status).toBe(400);
    expect((await POST(request({ password: "short" }))).status).toBe(422);
    expect((await POST(request({ password: 12345678901234 }))).status).toBe(422);
    expect(updateCalls).toHaveLength(0);
  });

  it("rejects an expired session without changing anything", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 401 }));
    const response = await POST(request({ password: goodPassword }));
    expect(response.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(updateCalls).toHaveLength(0);
  });

  it("updates the password in Supabase Auth using the user's own token, then clears force_password_change on that user's profile", async () => {
    userLookupOk();
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 200 }));
    const response = await POST(request({ password: goodPassword }));
    expect(response.status).toBe(200);

    const [putUrl, putInit] = fetchMock.mock.calls[1];
    expect(putUrl).toBe("https://test-project.supabase.co/auth/v1/user");
    expect(putInit.method).toBe("PUT");
    expect(putInit.headers.Authorization).toBe("Bearer access-token-value");
    expect(JSON.parse(putInit.body)).toEqual({ password: goodPassword });

    expect(updateCalls).toHaveLength(1);
    expect(updateCalls[0].table).toBe(profiles);
    expect(updateCalls[0].values).toMatchObject({ forcePasswordChange: false });
  });

  it("does NOT clear force_password_change when Supabase refuses the new password", async () => {
    userLookupOk();
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 422 }));
    const response = await POST(request({ password: goodPassword }));
    expect(response.status).toBe(400);
    expect(updateCalls).toHaveLength(0);
  });

  it("ignores any privilege-looking fields in the body (only the session decides who is changing a password)", async () => {
    userLookupOk();
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 200 }));
    const response = await POST(request({ password: goodPassword, central: "1", role: "super_admin", userId: "someone-else" }));
    expect(response.status).toBe(200);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ password: goodPassword });
  });
});
