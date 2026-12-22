import { and, desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { auditLogs, classroomPosts } from "@/db/schema";
import { isUuid, text } from "@/lib/admin-guard";
import { classroomStaff } from "@/lib/classroom-access";
import { cleanImageUrl, uploadClassFile } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const fail = (error: string, status = 422) => NextResponse.json({ error }, { status });
const who = (request: NextRequest) => classroomStaff(request.nextUrl.searchParams.get("campus") ?? "");

export async function GET(request: NextRequest) {
  const c = await who(request);
  if (!c) return fail("Sign in with a staff account.", 403);
  const q = request.nextUrl.searchParams;
  const pair = c.pairs.find((p) => p.classArmId === q.get("classArmId") && p.subjectId === q.get("subjectId"));
  const rows = pair ? await db.select().from(classroomPosts).where(and(eq(classroomPosts.classArmId, pair.classArmId), eq(classroomPosts.subjectId, pair.subjectId))).orderBy(desc(classroomPosts.createdAt)) : [];
  const posts = rows.map(({ filePath, authorId, ...post }) => ({ ...post, hasFile: !!filePath, canEdit: c.manager || authorId === c.me.profile.id }));
  return NextResponse.json({ pairs: c.pairs, posts });
}

/** Multipart form: create a post, or edit one when `id` is given. */
export async function POST(request: NextRequest) {
  const c = await who(request);
  if (!c) return fail("Sign in with a staff account.", 403);
  if (Number(request.headers.get("content-length") ?? 0) > 4_400_000) return fail("Files must be 4 MB or smaller.", 413);
  const form = await request.formData().catch(() => null);
  if (!form) return fail("Submit a valid post.", 400);
  const field = (name: string, max: number) => text(form.get(name), max);
  const pair = c.pairs.find((p) => p.classArmId === form.get("classArmId") && p.subjectId === form.get("subjectId"));
  if (!pair) return fail("That class and subject are not assigned to you.", 403);
  const id = form.get("id");
  const [current] = isUuid(id) ? await db.select().from(classroomPosts).where(and(eq(classroomPosts.id, id), eq(classroomPosts.campusId, c.campusId), eq(classroomPosts.classArmId, pair.classArmId), eq(classroomPosts.subjectId, pair.subjectId))) : [];
  if (id && (!current || !(c.manager || current.authorId === c.me.profile.id))) return fail("Only the author or an administrator can edit this post.", 403);
  const body = field("body", 5000), link = field("linkUrl", 1000), dueOn = field("dueOn", 10);
  const kind = form.get("kind") === "assignment" ? "assignment" as const : "note" as const;
  if (!body) return fail("Write a message.");
  if (link && !cleanImageUrl(link)) return fail("Links must start with https://");
  const values = { kind, body, linkUrl: link, dueOn: kind === "assignment" && /^\d{4}-\d{2}-\d{2}$/.test(dueOn) ? dueOn : null };
  const file = form.get("file");
  let attached = {};
  if (file instanceof File && file.size) {
    const stored = await uploadClassFile(file, `${c.campusId}/${pair.classArmId}`);
    if (!stored.ok) return fail(stored.error);
    attached = { filePath: stored.path, fileName: file.name.slice(0, 120) };
  }
  if (current) await db.update(classroomPosts).set({ ...values, ...attached }).where(eq(classroomPosts.id, current.id));
  else await db.insert(classroomPosts).values({ ...values, ...attached, campusId: c.campusId, classArmId: pair.classArmId, subjectId: pair.subjectId, authorId: c.me.profile.id, authorName: c.me.profile.fullName });
  await db.insert(auditLogs).values({ actorProfileId: c.me.profile.id, campusId: c.campusId, action: current ? "classroom_post_edited" : "classroom_post_added", entityType: "classroom_post", entityId: current?.id ?? pair.subjectId, metadata: { kind } });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const c = await who(request);
  if (!c) return fail("Sign in with a staff account.", 403);
  const id = request.nextUrl.searchParams.get("id");
  const [post] = isUuid(id) ? await db.select().from(classroomPosts).where(and(eq(classroomPosts.id, id), eq(classroomPosts.campusId, c.campusId))) : [];
  const mine = post && c.pairs.some((p) => p.classArmId === post.classArmId && p.subjectId === post.subjectId) && (c.manager || post.authorId === c.me.profile.id);
  if (!mine) return fail("Only the author or an administrator can delete this post.", 403);
  await db.delete(classroomPosts).where(eq(classroomPosts.id, post.id));
  await db.insert(auditLogs).values({ actorProfileId: c.me.profile.id, campusId: c.campusId, action: "classroom_post_deleted", entityType: "classroom_post", entityId: post.id, metadata: { body: post.body } });
  return NextResponse.json({ ok: true });
}
