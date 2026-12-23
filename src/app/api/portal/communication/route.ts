import { and, count, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { classArms, classTeachers, communicationMessages as messages, schoolClasses, staff } from "@/db/schema";
import { isUuid, text } from "@/lib/admin-guard";
import { classroomStaff } from "@/lib/classroom-access";
import { getStudentSession } from "@/lib/student-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const fail = (error: string, status = 422) => NextResponse.json({ error }, { status });

/** Who is asking, and which classes they may read and write. Staff send ?campus=, students do not. */
async function viewer(request: NextRequest) {
  const campus = request.nextUrl.searchParams.get("campus");
  if (!campus) {
    const s = (await getStudentSession())?.student;
    if (!s?.classArmId) return null;
    return { id: s.id, name: `${s.firstName} ${s.lastName}`, fromStaff: false, campusId: s.campusId, classes: [{ id: s.classArmId, label: "My class" }], moderates: new Set<string>() };
  }
  const c = await classroomStaff(campus);
  if (!c) return null;
  const all = await db.select({ id: classArms.id, className: schoolClasses.name, arm: classArms.name }).from(classArms)
    .innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id)).where(and(eq(schoolClasses.campusId, c.campusId), eq(classArms.active, true)));
  const led = c.manager ? all : await db.select({ id: classTeachers.classArmId }).from(classTeachers).innerJoin(staff, eq(classTeachers.staffId, staff.id))
    .where(and(eq(staff.profileId, c.me.profile.id), eq(staff.campusId, c.campusId), eq(staff.active, true)));
  const moderates = new Set<string>(led.map((l) => l.id));
  const classes = all.filter((a) => c.manager || moderates.has(a.id) || c.pairs.some((p) => p.classArmId === a.id))
    .map((a) => ({ id: a.id, label: `${a.className} ${a.arm}` })).sort((a, b) => a.label.localeCompare(b.label));
  return { id: c.me.profile.id, name: c.me.profile.fullName, fromStaff: true, campusId: c.campusId, classes, moderates };
}

export async function GET(request: NextRequest) {
  const v = await viewer(request);
  if (!v) return fail("Please sign in. Students also need to be in a class.", 403);
  const wanted = request.nextUrl.searchParams.get("classArmId");
  const arm = v.classes.find((c) => c.id === wanted) ?? v.classes[0];
  if (!arm) return NextResponse.json({ classes: [], messages: [] });
  const where = and(eq(messages.classArmId, arm.id), eq(messages.campusId, v.campusId));
  const top = await db.select().from(messages).where(and(where, isNull(messages.parentId))).orderBy(desc(messages.createdAt)).limit(50);
  const replies = top.length ? await db.select().from(messages).where(and(where, inArray(messages.parentId, top.map((m) => m.id)))).orderBy(messages.createdAt) : [];
  const rows = [...top, ...replies].map(({ authorId, ...m }) => ({ ...m, canDelete: authorId === v.id || v.moderates.has(arm.id) }));
  return NextResponse.json({ classes: v.classes, classArmId: arm.id, messages: rows });
}

export async function POST(request: NextRequest) {
  const v = await viewer(request);
  if (!v) return fail("Please sign in again.", 403);
  const input = await request.json().catch(() => null);
  const body = text(input?.body, 2000);
  const arm = v.classes.find((c) => c.id === input?.classArmId);
  if (!arm) return fail("You cannot write to that class.", 403);
  if (!body) return fail("Write a message.");
  const parentId = isUuid(input?.parentId) ? input.parentId : null;
  if (parentId) {
    const [parent] = await db.select().from(messages).where(and(eq(messages.id, parentId), eq(messages.classArmId, arm.id), isNull(messages.parentId)));
    if (!parent) return fail("That message no longer exists.", 404);
  }
  const [recent] = await db.select({ n: count() }).from(messages).where(and(eq(messages.authorId, v.id), gt(messages.createdAt, new Date(Date.now() - 60_000))));
  if ((recent?.n ?? 0) >= 10) return fail("Slow down and try again in a minute.", 429);
  await db.insert(messages).values({ campusId: v.campusId, classArmId: arm.id, parentId, authorId: v.id, authorName: v.name, fromStaff: v.fromStaff, body });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const v = await viewer(request);
  const id = request.nextUrl.searchParams.get("id");
  if (!v || !isUuid(id)) return fail("Not allowed.", 403);
  const [m] = await db.select().from(messages).where(and(eq(messages.id, id), eq(messages.campusId, v.campusId)));
  if (!m || !v.classes.some((c) => c.id === m.classArmId) || !(m.authorId === v.id || v.moderates.has(m.classArmId))) return fail("Not allowed.", 403);
  await db.delete(messages).where(eq(messages.id, id));
  return NextResponse.json({ ok: true });
}
