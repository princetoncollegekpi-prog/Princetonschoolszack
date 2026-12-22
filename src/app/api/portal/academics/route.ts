import { isDuplicate } from "@/lib/db-errors";
import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, classArms, classSubjects, schoolClasses, students, subjects } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const canManage = (role: string) => role === "super_admin" || role === "head_of_campus" || role === "campus_admin";
const textValue = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";

export async function GET(request: NextRequest) {
  const campusSlug = request.nextUrl.searchParams.get("campus") ?? "";
  const identity = await getPortalIdentity({ campusSlug });
  if (!identity) return NextResponse.json({ error: "Sign in with an authorised campus account." }, { status: 401 });
  if (identity.profile.forcePasswordChange) return NextResponse.json({ error: "Change your initial password first." }, { status: 403 });
  if (!canManage(identity.role) || !identity.campus) return NextResponse.json({ error: "Your role cannot manage academic structure." }, { status: 403 });

  const [arms, campusSubjects, allocations] = await Promise.all([
    db.select({ id: classArms.id, classId: schoolClasses.id, className: schoolClasses.name, armName: classArms.name })
      .from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
      .where(and(eq(schoolClasses.campusId, identity.campus.id), eq(schoolClasses.active, true), eq(classArms.active, true)))
      .orderBy(asc(schoolClasses.sortOrder), asc(schoolClasses.name), asc(classArms.name)),
    db.select({ id: subjects.id, code: subjects.code, name: subjects.name })
      .from(subjects).where(and(or(isNull(subjects.campusId), eq(subjects.campusId, identity.campus.id)), eq(subjects.active, true))).orderBy(asc(subjects.name)),
    db.select({ classArmId: classSubjects.classArmId, subjectId: classSubjects.subjectId, active: classSubjects.active })
      .from(classSubjects)
      .innerJoin(classArms, eq(classSubjects.classArmId, classArms.id))
      .innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
      .where(eq(schoolClasses.campusId, identity.campus.id)),
  ]);
  return NextResponse.json({ arms, subjects: campusSubjects, allocations });
}

export async function POST(request: NextRequest) {
  const campusSlug = request.nextUrl.searchParams.get("campus") ?? "";
  const identity = await getPortalIdentity({ campusSlug });
  if (!identity) return NextResponse.json({ error: "Sign in with an authorised campus account." }, { status: 401 });
  if (identity.profile.forcePasswordChange) return NextResponse.json({ error: "Change your initial password first." }, { status: 403 });
  if (!canManage(identity.role) || !identity.campus) return NextResponse.json({ error: "Your role cannot change academic structure." }, { status: 403 });

  let body: { action?: unknown; name?: unknown; arms?: unknown; code?: unknown; classArmId?: unknown; subjectId?: unknown; active?: unknown; classId?: unknown; classArmIds?: unknown; subjectIds?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Submit a valid academic update." }, { status: 400 }); }
  const action = textValue(body.action, 30);

  try {
    if (action === "create_class") {
      const name = textValue(body.name, 80);
      const arms = Array.isArray(body.arms) ? [...new Set(body.arms.map((arm) => textValue(arm, 50).trim()).filter(Boolean))] : [];
      if (name.length < 2 || arms.length < 1 || arms.length > 12) return NextResponse.json({ error: "Enter a class name and between 1 and 12 class arms." }, { status: 422 });
      const created = await db.transaction(async (tx) => {
        const campusId = identity.campus!.id;
        const [known] = await tx.select({ id: schoolClasses.id }).from(schoolClasses).where(and(eq(schoolClasses.campusId, campusId), eq(schoolClasses.name, name))).limit(1);
        const [schoolClass] = known
          ? await tx.update(schoolClasses).set({ active: true }).where(eq(schoolClasses.id, known.id)).returning({ id: schoolClasses.id, name: schoolClasses.name })
          : await tx.insert(schoolClasses).values({ campusId, name }).returning({ id: schoolClasses.id, name: schoolClasses.name });
        const oldArms = await tx.select({ name: classArms.name, active: classArms.active }).from(classArms).where(eq(classArms.classId, schoolClass.id));
        if (arms.every((arm) => oldArms.some((o) => o.name === arm && o.active))) return null;
        // Adding to an existing class adds new arms and brings back removed ones.
        const newArms = await tx.insert(classArms).values(arms.map((arm) => ({ classId: schoolClass.id, name: arm })))
          .onConflictDoUpdate({ target: [classArms.classId, classArms.name], set: { active: true } }).returning({ id: classArms.id, name: classArms.name });
        await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId, action: "class_created", entityType: "school_class", entityId: schoolClass.id, metadata: { name, arms } });
        return { schoolClass, arms: newArms };
      });
      if (!created) return NextResponse.json({ error: "That class and arm already exist." }, { status: 409 });
      return NextResponse.json({ ok: true, created }, { status: 201 });
    }

    if (action === "create_subject") {
      const code = textValue(body.code, 30).toUpperCase();
      const name = textValue(body.name, 120);
      if (!/^[A-Z0-9_-]{1,30}$/.test(code) || name.length < 2) return NextResponse.json({ error: "Enter a valid subject code and name." }, { status: 422 });
      // A removed subject with the same code is brought back; an active one is still a duplicate.
      const [subject] = await db.insert(subjects).values({ campusId: identity.campus.id, code, name })
        .onConflictDoUpdate({ target: [subjects.campusId, subjects.code], set: { name, active: true }, setWhere: eq(subjects.active, false) })
        .returning({ id: subjects.id, code: subjects.code, name: subjects.name });
      if (!subject) return NextResponse.json({ error: "That subject code already exists in this campus." }, { status: 409 });
      await db.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: identity.campus.id, action: "subject_created", entityType: "subject", entityId: subject.id, metadata: { code, name } });
      return NextResponse.json({ ok: true, subject }, { status: 201 });
    }

    if (action === "set_subjects") {
      const ids = (value: unknown) => Array.isArray(value) ? [...new Set(value.map((id) => textValue(id, 50).toLowerCase()))] : [];
      const armIds = ids(body.classArmIds), subjectIds = ids(body.subjectIds), active = body.active;
      const valid = (list: string[]) => list.length > 0 && list.length <= 500 && list.every((id) => /^[0-9a-f-]{36}$/.test(id));
      if (!valid(armIds) || !valid(subjectIds) || typeof active !== "boolean") return NextResponse.json({ error: "Choose valid classes and subjects." }, { status: 422 });
      const campusId = identity.campus.id;
      const [arms, found] = await Promise.all([
        db.select({ id: classArms.id }).from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
          .where(and(inArray(classArms.id, armIds), eq(schoolClasses.campusId, campusId), eq(classArms.active, true), eq(schoolClasses.active, true))),
        db.select({ id: subjects.id }).from(subjects)
          .where(and(inArray(subjects.id, subjectIds), or(isNull(subjects.campusId), eq(subjects.campusId, campusId)), eq(subjects.active, true))),
      ]);
      // All or nothing: one record outside this campus rejects the whole request.
      if (arms.length !== armIds.length || found.length !== subjectIds.length) return NextResponse.json({ error: "Some classes or subjects are not available. Reload and try again." }, { status: 404 });
      await db.transaction(async (tx) => {
        const scope = and(inArray(classSubjects.classArmId, armIds), inArray(classSubjects.subjectId, subjectIds));
        const existing = await tx.select({ armId: classSubjects.classArmId, subjectId: classSubjects.subjectId }).from(classSubjects).where(scope);
        await tx.update(classSubjects).set({ active }).where(scope);
        const have = new Set(existing.map((row) => `${row.armId}:${row.subjectId}`));
        const missing = active ? armIds.flatMap((classArmId) => subjectIds.filter((subjectId) => !have.has(`${classArmId}:${subjectId}`)).map((subjectId) => ({ classArmId, subjectId, active: true }))) : [];
        if (missing.length) await tx.insert(classSubjects).values(missing);
        await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId, action: "class_subjects_bulk_changed", entityType: "class_subject", entityId: campusId, metadata: { classArmIds: armIds, subjectIds, active } });
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "toggle_subject") {
      const classArmId = textValue(body.classArmId, 50);
      const subjectId = textValue(body.subjectId, 50);
      const active = body.active;
      if (!/^[0-9a-f-]{36}$/i.test(classArmId) || !/^[0-9a-f-]{36}$/i.test(subjectId) || typeof active !== "boolean") return NextResponse.json({ error: "Choose a valid class, subject and allocation state." }, { status: 422 });
      const [arm] = await db.select({ id: classArms.id }).from(classArms)
        .innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
        .where(and(eq(classArms.id, classArmId), eq(schoolClasses.campusId, identity.campus.id), eq(classArms.active, true), eq(schoolClasses.active, true))).limit(1);
      const [subject] = await db.select({ id: subjects.id }).from(subjects)
        .where(and(eq(subjects.id, subjectId), or(isNull(subjects.campusId), eq(subjects.campusId, identity.campus.id)), eq(subjects.active, true))).limit(1);
      if (!arm || !subject) return NextResponse.json({ error: "That class or subject is outside this campus." }, { status: 404 });

      await db.transaction(async (tx) => {
        const [existing] = await tx.select({ id: classSubjects.id }).from(classSubjects).where(and(eq(classSubjects.classArmId, classArmId), eq(classSubjects.subjectId, subjectId))).limit(1);
        if (existing) await tx.update(classSubjects).set({ active }).where(eq(classSubjects.id, existing.id));
        else if (active) await tx.insert(classSubjects).values({ classArmId, subjectId, active: true });
        await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: identity.campus!.id, action: "class_subject_allocation_changed", entityType: "class_subject", entityId: existing?.id ?? `${classArmId}:${subjectId}`, metadata: { classArmId, subjectId, active } });
      });
      return NextResponse.json({ ok: true, classArmId, subjectId, active });
    }

    if (["update_subject", "remove_subject", "update_arm", "remove_arm"].includes(action)) {
      const campusId = identity.campus.id;
      const isSubject = action.endsWith("subject");
      const id = textValue(isSubject ? body.subjectId : body.classArmId, 50);
      if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Choose a valid record." }, { status: 422 });
      const name = textValue(body.name, isSubject ? 120 : 50);
      const audit = { actorProfileId: identity.profile.id, campusId, action, entityType: isSubject ? "subject" : "class_arm", entityId: id, metadata: { name } };

      if (isSubject) {
        const owned = and(eq(subjects.id, id), eq(subjects.campusId, campusId), eq(subjects.active, true));
        const [found] = await db.select({ id: subjects.id }).from(subjects).where(owned).limit(1);
        if (!found) return NextResponse.json({ error: "Only this campus's own subjects can be changed." }, { status: 404 });
        const code = textValue(body.code, 30).toUpperCase();
        if (action === "update_subject" && (!/^[A-Z0-9_-]{1,30}$/.test(code) || name.length < 2)) return NextResponse.json({ error: "Enter a valid subject code and name." }, { status: 422 });
        await db.transaction(async (tx) => {
          if (action === "update_subject") await tx.update(subjects).set({ code, name }).where(owned);
          else {
            await tx.update(subjects).set({ active: false }).where(owned);
            await tx.update(classSubjects).set({ active: false }).where(eq(classSubjects.subjectId, id));
          }
          await tx.insert(auditLogs).values(audit);
        });
        return NextResponse.json({ ok: true });
      }

      const [arm] = await db.select({ classId: schoolClasses.id }).from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
        .where(and(eq(classArms.id, id), eq(schoolClasses.campusId, campusId), eq(classArms.active, true))).limit(1);
      if (!arm) return NextResponse.json({ error: "That class is outside this campus." }, { status: 404 });
      const className = textValue(body.code, 80);
      if (action === "update_arm" && (!name || className.length < 2)) return NextResponse.json({ error: "Enter the class and arm names." }, { status: 422 });
      if (action === "remove_arm") {
        const [pupil] = await db.select({ id: students.id }).from(students).where(and(eq(students.classArmId, id), eq(students.status, "active"))).limit(1);
        if (pupil) return NextResponse.json({ error: "Move the pupils out of this class before removing it." }, { status: 409 });
      }
      await db.transaction(async (tx) => {
        if (action === "update_arm") {
          await tx.update(classArms).set({ name }).where(eq(classArms.id, id));
          await tx.update(schoolClasses).set({ name: className }).where(eq(schoolClasses.id, arm.classId));
        } else {
          await tx.update(classArms).set({ active: false }).where(eq(classArms.id, id));
          const [left] = await tx.select({ id: classArms.id }).from(classArms).where(and(eq(classArms.classId, arm.classId), eq(classArms.active, true))).limit(1);
          if (!left) await tx.update(schoolClasses).set({ active: false }).where(eq(schoolClasses.id, arm.classId));
        }
        await tx.insert(auditLogs).values(audit);
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Choose a supported academic action." }, { status: 400 });
  } catch (error) {
    if (isDuplicate(error)) return NextResponse.json({ error: "That class, arm or subject code already exists in this campus." }, { status: 409 });
    console.error("Academic structure update failed", error);
    return NextResponse.json({ error: "The academic update could not be saved." }, { status: 503 });
  }
}
