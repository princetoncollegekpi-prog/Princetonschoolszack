import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { classArms, classSubjects, schoolClasses, staff, subjects, teacherAssignments } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";

/** Teachers get the class + subject pairs assigned to them. Administrators get all of the campus. */
export async function classroomStaff(campusSlug: string) {
  const me = await getPortalIdentity({ campusSlug });
  if (!me?.campus || me.profile.forcePasswordChange || !["super_admin", "head_of_campus", "campus_admin", "teacher"].includes(me.role)) return null;
  const manager = me.role !== "teacher";
  let pairs = await db.select({ classArmId: classSubjects.classArmId, subjectId: classSubjects.subjectId, className: schoolClasses.name, armName: classArms.name, subjectName: subjects.name })
    .from(classSubjects).innerJoin(classArms, eq(classSubjects.classArmId, classArms.id)).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id)).innerJoin(subjects, eq(classSubjects.subjectId, subjects.id))
    .where(and(eq(schoolClasses.campusId, me.campus.id), eq(classSubjects.active, true))).orderBy(asc(schoolClasses.sortOrder), asc(schoolClasses.name), asc(classArms.name), asc(subjects.name));
  if (!manager) {
    const own = await db.select({ classArmId: teacherAssignments.classArmId, subjectId: teacherAssignments.subjectId }).from(teacherAssignments).innerJoin(staff, eq(teacherAssignments.staffId, staff.id))
      .where(and(eq(staff.profileId, me.profile.id), eq(staff.campusId, me.campus.id), eq(staff.active, true), eq(teacherAssignments.active, true)));
    pairs = pairs.filter((p) => own.some((o) => o.classArmId === p.classArmId && o.subjectId === p.subjectId));
  }
  return { me, campusId: me.campus.id, manager, pairs };
}
