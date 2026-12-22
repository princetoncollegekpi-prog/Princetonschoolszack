import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queueSelects, resetDbMock } from "@/test/db-mock";

vi.mock("@/db", () => import("@/test/db-mock"));
const getPortalIdentity = vi.fn();
vi.mock("@/lib/portal-auth", () => ({ getPortalIdentity: (...args: unknown[]) => getPortalIdentity(...args) }));
const uploadImage = vi.fn();
vi.mock("@/lib/storage", async (original) => ({ ...(await original<typeof import("@/lib/storage")>()), uploadImage: (...args: unknown[]) => uploadImage(...args) }));

import { POST } from "./route";

const ID = "11111111-1111-1111-1111-111111111111";
function post(fields: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  form.set("file", new File([new Uint8Array(32)], "photo.jpg", { type: "image/jpeg" }));
  return POST(new NextRequest("http://localhost/api/portal/photo?campus=college", { method: "POST", body: form }));
}
const identity = (role: string) => ({ role, profile: { id: "p1", forcePasswordChange: false }, campus: { id: "campus-1", slug: "college" } });

beforeEach(() => { resetDbMock(); getPortalIdentity.mockReset(); uploadImage.mockReset(); });

describe("POST /api/portal/photo", () => {
  it("refuses teachers, parents and students", async () => {
    getPortalIdentity.mockResolvedValue(identity("teacher"));
    expect((await post({ kind: "student", id: ID })).status).toBe(403);
    expect(uploadImage).not.toHaveBeenCalled();
  });
  it("will not touch a record that belongs to another campus", async () => {
    getPortalIdentity.mockResolvedValue(identity("campus_admin"));
    queueSelects([]); // ownership lookup finds nothing in this campus
    expect((await post({ kind: "staff", id: ID })).status).toBe(404);
    expect(uploadImage).not.toHaveBeenCalled();
  });
  it("uploads and saves the photo for a record in the admin's own campus", async () => {
    getPortalIdentity.mockResolvedValue(identity("head_of_campus"));
    queueSelects([{ id: ID }]);
    uploadImage.mockResolvedValue({ ok: true, url: "p.jpg" });
    const response = await post({ kind: "student", id: ID });
    expect(response.status).toBe(200);
    expect((await response.json()).url).toContain("/api/portal/photo?campus=college&kind=student");
    expect(uploadImage).toHaveBeenCalledWith(expect.any(File), "students/campus-1", "person-photos");
  });
});
