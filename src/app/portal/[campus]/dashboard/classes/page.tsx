import Link from "next/link";
import { and, asc, eq, isNull, or } from "drizzle-orm";
import { redirect } from "next/navigation";
import { AcademicManager } from "@/components/academic-manager";
import { AcademicEditor } from "@/components/academic-editor";
import { db } from "@/db";
import { classArms, classSubjects, schoolClasses, subjects } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";
import { CampusShell } from "@/components/campus-shell";

export const dynamic = "force-dynamic";

export default async function CampusClassesPage({ params }: { params: Promise<{ campus: string }> }) {
  const { campus: slug } = await params;
  const identity = await getPortalIdentity({ campusSlug: slug });
  if (!identity) redirect(`/portal/${slug}/login`);
  if (identity.profile.forcePasswordChange) redirect(`/portal/change-password?campus=${encodeURIComponent(slug)}`);
  if (!identity.campus) redirect("/portal/super-admin/dashboard");
  if (identity.role !== "super_admin" && identity.role !== "head_of_campus" && identity.role !== "campus_admin") redirect(`/portal/${slug}/dashboard`);

  const [arms, campusSubjects, allocations] = await Promise.all([
    db.select({ id: classArms.id, classId: schoolClasses.id, className: schoolClasses.name, armName: classArms.name })
      .from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
      .where(and(eq(schoolClasses.campusId, identity.campus.id), eq(schoolClasses.active, true), eq(classArms.active, true)))
      .orderBy(asc(schoolClasses.sortOrder), asc(schoolClasses.name), asc(classArms.name)),
    db.select({ id: subjects.id, code: subjects.code, name: subjects.name })
      .from(subjects).where(and(or(isNull(subjects.campusId), eq(subjects.campusId, identity.campus.id)), eq(subjects.active, true))).orderBy(asc(subjects.name)),
    db.select({ classArmId: classSubjects.classArmId, subjectId: classSubjects.subjectId, active: classSubjects.active })
      .from(classSubjects).innerJoin(classArms, eq(classSubjects.classArmId, classArms.id)).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
      .where(eq(schoolClasses.campusId, identity.campus.id)),
  ]);

  return (
    <CampusShell slug={slug} campus={identity.campus} role={identity.role} active="classes" pageLabel="Classes & subjects" pageSubtitle="Campus academic structure">
        <div className="workspace-content"><div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Academic management</p><h1>Classes & subjects.</h1><p>Configure class arms and tick the subjects taught in each one.</p></div><Link className="button button--burgundy" href={`/api/cbt/lan-package?campus=${encodeURIComponent(slug)}`}>Download LAN CBT bundle <span aria-hidden="true">↓</span></Link></div><AcademicManager initialArms={arms} initialSubjects={campusSubjects} initialAllocations={allocations} campus={slug} /><AcademicEditor arms={arms} subjects={campusSubjects} campus={slug} /></div></CampusShell>
  );
}
