import { getSiteContent } from "@/lib/site-content";
import { and, asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { StudentManager } from "@/components/student-manager";
import { ClassPromotion } from "@/components/class-promotion";
import { StudentEditor } from "@/components/student-editor";
import { db } from "@/db";
import { classArms, guardians, schoolClasses, studentGuardians, students } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";
import { CampusShell } from "@/components/campus-shell";

export const dynamic = "force-dynamic";

export default async function CampusStudentsPage({ params }: { params: Promise<{ campus: string }> }) {
  const { campus: slug } = await params;
  const identity = await getPortalIdentity({ campusSlug: slug });
  if (!identity) redirect(`/portal/${slug}/login`);
  if (identity.profile.forcePasswordChange) redirect(`/portal/change-password?campus=${encodeURIComponent(slug)}`);
  if (!identity.campus) redirect("/portal/super-admin/dashboard");
  if (identity.role !== "super_admin" && identity.role !== "head_of_campus" && identity.role !== "campus_admin") redirect(`/portal/${slug}/dashboard`);

  const [classes, studentRows] = await Promise.all([
    db.select({ id: classArms.id, className: schoolClasses.name, armName: classArms.name })
      .from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
      .where(eq(schoolClasses.campusId, identity.campus.id))
      .orderBy(asc(schoolClasses.sortOrder), asc(schoolClasses.name), asc(classArms.name)),
    db.select({
      id: students.id,
      admissionNumber: students.admissionNumber,
      firstName: students.firstName,
      middleName: students.middleName,
      lastName: students.lastName,
      dateOfBirth: students.dateOfBirth,
      gender: students.gender,
      classArmId: students.classArmId,
      className: schoolClasses.name,
      armName: classArms.name,
      guardianName: guardians.fullName,
      guardianRelationship: studentGuardians.relationship,
      guardianPhone: guardians.phone,
      guardianEmail: guardians.email,
      photographUrl: students.photographUrl,
      status: students.status,
      admissionDate: students.admissionDate,
    })
      .from(students)
      .leftJoin(classArms, eq(students.classArmId, classArms.id))
      .leftJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
      .leftJoin(studentGuardians, and(eq(studentGuardians.studentId, students.id), eq(studentGuardians.primaryContact, true)))
      .leftJoin(guardians, eq(studentGuardians.guardianId, guardians.id))
      .where(eq(students.campusId, identity.campus.id))
      .orderBy(asc(students.lastName), asc(students.firstName)),
  ]);

  return (
    <CampusShell slug={slug} campus={identity.campus} role={identity.role} active="students" pageLabel="Students" pageSubtitle="Student and guardian records">
        <div className="workspace-content">
          <div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Student management</p><h1>Campus student register.</h1><p>Register a student, keep guardian details linked and print a simple student ID card.</p></div><div className="workspace-page-heading__count"><strong>{studentRows.length}</strong><span>registered students</span></div></div>
          <StudentManager initialStudents={studentRows} classes={classes} campus={slug} logoUrl={(await getSiteContent()).logoUrl} />
          <StudentEditor pupils={studentRows} arms={classes} campus={slug} />
          <ClassPromotion campus={slug} />
        </div>
      </CampusShell>
  );
}
