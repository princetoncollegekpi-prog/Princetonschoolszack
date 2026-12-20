import Link from "next/link";
import { headers } from "next/headers";
import { and, asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { ClassSlipManager, type SlipStudent } from "@/components/class-slip-manager";
import { LogoutButton } from "@/components/logout-button";
import { SchoolWordmark } from "@/components/school-mark";
import { db } from "@/db";
import { classArms, guardians, schoolClasses, staff, studentGuardians, students, teacherAssignments } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

function currentPeriodLabel() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const sessionStart = month >= 8 ? year : year - 1;
  const term = month >= 9 ? "First Term" : month >= 5 ? "Third Term" : "Second Term";
  return `${sessionStart}/${sessionStart + 1} - ${term}`;
}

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
      const assignments = await db.select({ classArmId: teacherAssignments.classArmId }).from(teacherAssignments).where(and(eq(teacherAssignments.staffId, teacher.id), eq(teacherAssignments.active, true)));
      allowedClassIds = [...new Set(assignments.map((assignment) => assignment.classArmId))];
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
  const headerList = await headers();
  const siteUrl = process.env.APP_URL ?? `${headerList.get("x-forwarded-proto") ?? "http"}://${headerList.get("host") ?? "localhost:3000"}`;

  return (
    <main className="workspace-page">
      <aside className="workspace-sidebar">
        <Link className="workspace-sidebar__brand" href="/"><SchoolWordmark compact /></Link>
        <div className="workspace-sidebar__campus"><span>{identity.campus.division} division</span><strong>{identity.campus.name}</strong></div>
        <nav aria-label="Class teacher workspace">
          <Link className="workspace-nav-link" href={`/portal/${slug}/dashboard`}><span>◈</span> Overview</Link>
          <Link className="workspace-nav-link workspace-nav-link--active" href={`/portal/${slug}/dashboard/my-class`}><span>♧</span> My class & slips</Link>
          <Link className="workspace-nav-link" href={`/portal/${slug}/dashboard/cbt`}><span>⌑</span> Question bank & CBT</Link>
          {manager && <Link className="workspace-nav-link" href={`/portal/${slug}/dashboard/students`}><span>♙</span> Student register</Link>}
        </nav>
        <div className="workspace-sidebar__bottom"><p>Class teachers see only assigned class arms. Login details match the LAN CBT package.</p><LogoutButton /></div>
      </aside>
      <section className="workspace-main">
        <header className="workspace-topbar"><div><span className="workspace-topbar__crumb"><Link href={`/portal/${slug}/dashboard`}>{identity.campus.name}</Link> <span>/</span> My class</span><p>Student details and printable login slips</p></div><Link href="/" className="workspace-topbar__public">View school website ↗</Link></header>
        <div className="workspace-content">
          <div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Class teacher register</p><h1>My students & login slips.</h1><p>View student and guardian details, generate school usernames/passwords and print the same slips used for online and LAN CBT sign-in.</p></div></div>
          {classes.length ? <ClassSlipManager campus={slug} classes={classes} initialClassArmId={selectedClassArmId} students={slipStudents} periodLabel={currentPeriodLabel()} siteUrl={siteUrl} /> : <div className="workspace-empty"><span>▦</span><h3>No assigned class yet.</h3><p>Ask a campus administrator to assign this teacher to a class arm and subject.</p></div>}
        </div>
      </section>
    </main>
  );
}
