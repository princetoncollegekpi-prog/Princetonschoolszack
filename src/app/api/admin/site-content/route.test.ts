import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, resetDbMock } from "@/test/db-mock";

vi.mock("@/db", () => import("@/test/db-mock"));
const getPortalIdentity = vi.fn();
vi.mock("@/lib/portal-auth", () => ({ getPortalIdentity: (...args: unknown[]) => getPortalIdentity(...args) }));

import { PUT } from "./route";

const put = (body: unknown) => PUT(new NextRequest("http://localhost/api/admin/site-content", { method: "PUT", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }));
const admin = { profile: { id: "p1", forcePasswordChange: false } };

beforeEach(() => { resetDbMock(); getPortalIdentity.mockReset(); });

describe("PUT /api/admin/site-content", () => {
  it("is closed to everyone except the Super Admin", async () => {
    getPortalIdentity.mockResolvedValue(null);
    expect((await put({ key: "site.logo", value: { url: "https://x.test/a.png" } })).status).toBe(403);
    expect(getPortalIdentity).toHaveBeenCalledWith({ expectedRole: "super_admin" });
    expect(db.transaction).not.toHaveBeenCalled();
  });
  it("refuses a Super Admin who has not yet changed the initial password", async () => {
    getPortalIdentity.mockResolvedValue({ profile: { id: "p1", forcePasswordChange: true } });
    expect((await put({ key: "site.logo", value: {} })).status).toBe(403);
  });
  it("rejects unknown content keys", async () => {
    getPortalIdentity.mockResolvedValue(admin);
    expect((await put({ key: "site.secret", value: {} })).status).toBe(422);
  });
  it("strips unsafe image links before saving", async () => {
    getPortalIdentity.mockResolvedValue(admin);
    db.transaction.mockResolvedValueOnce(undefined);
    const response = await put({ key: "site.photos", value: { learning: "javascript:alert(1)", collageOne: "https://cdn.test/one.jpg", extra: "ignored" } });
    expect(response.status).toBe(200);
    expect((await response.json()).value).toEqual({ learning: "", collageOne: "https://cdn.test/one.jpg", collageTwo: "", collageThree: "" });
  });
  it("keeps only safe gallery photos and trims captions", async () => {
    getPortalIdentity.mockResolvedValue(admin);
    db.transaction.mockResolvedValueOnce(undefined);
    const response = await put({ key: "site.gallery", value: { items: [{ url: "https://cdn.test/a.jpg", caption: "  Sports day  " }, { url: "javascript:alert(1)", caption: "bad" }, "nope"] } });
    expect(response.status).toBe(200);
    expect((await response.json()).value).toEqual({ items: [{ type: "image", url: "https://cdn.test/a.jpg", caption: "Sports day" }] });
  });
  it("accepts YouTube links as gallery videos and rejects other video links", async () => {
    getPortalIdentity.mockResolvedValue(admin);
    db.transaction.mockResolvedValueOnce(undefined);
    const response = await put({ key: "site.gallery", value: { items: [{ type: "video", url: "https://youtu.be/dQw4w9WgXcQ?si=abc", caption: "Concert" }, { type: "video", url: "https://evil.test/watch?v=dQw4w9WgXcQ" }, { type: "video", url: "https://www.youtube.com/shorts/aaaaaaaaaaa" }] } });
    expect((await response.json()).value).toEqual({ items: [{ type: "video", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", caption: "Concert" }, { type: "video", url: "https://www.youtube.com/watch?v=aaaaaaaaaaa", caption: "" }] });
  });
});
