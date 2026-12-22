import { headers } from "next/headers";
import { and, asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { ClassSlipManager, type SlipStudent } from "@/components/class-slip-manager";
import { db } from "@/db";
import { currentPeriod } from "@/lib/period";
import { DEFAULT_SETTINGS } from "@/lib/report";
import { getSiteContent } from "@/lib/site-content";
import { academicSessions, academicTerms, reportSettings, classArms, guardians, schoolClasses, staff, studentGuardians, students, classTeachers } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";
import { CampusShell } from "@/components/campus-shell";

export const dynamic = "force-dynamic";

export default async function MyClassPage({ params, searchParams }: { params: Promise<{ campus: string }>; searchParams: Promise<{ class?: string }> }) {
  const { campus: slug } = await params;
  const query = await searchParams;
  const identity = await getPortalIdentity({ campusSlug: slug });
  if (!identity) redirect(`/portal/${slug}/login`);
  if (identity.profile.forcePasswordChange) redirect(`/portal/change-password?campus=${encodeURIComponent(slug)}`);
  if (!identity.campus) redirect("/portal/super-admin/dashboard");

  const manager = identity.role === "super_admin" || identity.role === "head_of_campus" || identity.role === "campus_admin";
  let allowedClassIds: string[] | null = null;
  if (!manager) {
    if (identity.role !== "teacher") redirect(`/portal/${slug}/dashboard`);
    const [teacher] = await db.select({ id: staff.id }).from(staff).where(and(eq(staff.profileId, identity.profile.id), eq(staff.campusId, identity.campus.id), eq(staff.active, true))).limit(1);
    if (!teacher) allowedClassIds = [];
    else {
      const own = await db.select({ classArmId: classTeachers.classArmId }).from(classTeachers).where(eq(classTeachers.staffId, teacher.id));
      allowedClassIds = own.map((row) => row.classArmId);
    }
  }

  const classRows = await db.select({ id: classArms.id, className: schoolClasses.name, armName: classArms.name })
    .from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
    .where(and(eq(schoolClasses.campusId, identity.campus.id), eq(schoolClasses.active, true), eq(classArms.active, true)))
    .orderBy(asc(schoolClasses.sortOrder), asc(schoolClasses.name), asc(classArms.name));
  const classes = classRows.filter((item) => !allowedClassIds || allowedClassIds.includes(item.id)).map((item) => ({ id: item.id, label: `${item.className} · ${item.armName}` }));
  const selectedClassArmId = classes.some((item) => item.id === query.class) ? query.class! : classes[0]?.id ?? "";

  const studentRows = selectedClassArmId ? await db.select({
    id: students.id, admissionNumber: students.admissionNumber, username: students.username, passwordHash: students.passwordHash,
    firstName: students.firstName, middleName: students.middleName, lastName: students.lastName, gender: students.gender, dateOfBirth: students.dateOfBirth,
    photographUrl: students.photographUrl, guardianName: guardians.fullName, guardianPhone: guardians.phone, guardianEmail: guardians.email, guardianAddress: guardians.address,
  }).from(students)
    .leftJoin(studentGuardians, and(eq(studentGuardians.studentId, students.id), eq(studentGuardians.primaryContact, true)))
    .leftJoin(guardians, eq(studentGuardians.guardianId, guardians.id))
    .where(and(eq(students.campusId, identity.campus.id), eq(students.classArmId, selectedClassArmId), eq(students.status, "active")))
    .orderBy(asc(students.lastName), asc(students.firstName)) : [];

  const slipStudents: SlipStudent[] = studentRows.map((student) => ({ ...student, hasPassword: Boolean(student.passwordHash) }));
  const terms = await db.select({ term: academicTerms.name, session: academicSessions.name, startsOn: academicTerms.startsOn, endsOn: academicTerms.endsOn, sessionStartsOn: academicSessions.startsOn, sessionEndsOn: academicSessions.endsOn })
    .from(academicTerms).innerJoin(academicSessions, eq(academicTerms.sessionId, academicSessions.id)).where(eq(academicSessions.campusId, identity.campus.id));
  const periodLabel = currentPeriod(terms, new Date().toISOString().slice(0, 10));
  const [settings] = await db.select({ motto: reportSettings.motto }).from(reportSettings).where(eq(reportSettings.campusId, identity.campus.id));
  const school = { name: identity.campus.name, address: identity.campus.address, motto: settings?.motto || DEFAULT_SETTINGS.motto, logoUrl: (await getSiteContent()).logoUrl };
  const headerList = await headers();
  const siteUrl = process.env.APP_URL ?? `${headerList.get("x-forwarded-proto") ?? "http"}://${headerList.get("host") ?? "localhost:3000"}`;

  return (
    <CampusShell slug={slug} campus={identity.campus} role={identity.role} active="my-class" pageLabel="My class" pageSubtitle="Student details and printable login slips">
        <div className="workspace-content">
          <div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Class teacher register</p><h1>My students & login slips.</h1><p>View student and guardian details, generate school usernames/passwords and print the same slips used for online and LAN CBT sign-in.</p></div></div>
          {classes.length ? <ClassSlipManager campus={slug} classes={classes} initialClassArmId={selectedClassArmId} students={slipStudents} periodLabel={periodLabel} school={school} siteUrl={siteUrl} /> : <div className="workspace-empty"><span>▦</span><h3>No assigned class yet.</h3><p>Ask a campus administrator to assign this teacher as its class teacher.</p></div>}
        </div>
      </CampusShell>
  );
}
