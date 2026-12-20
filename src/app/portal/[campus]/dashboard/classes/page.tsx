import Link from "next/link";
import { and, asc, eq, isNull, or } from "drizzle-orm";
import { redirect } from "next/navigation";
import { AcademicManager } from "@/components/academic-manager";
import { LogoutButton } from "@/components/logout-button";
import { SchoolWordmark } from "@/components/school-mark";
import { db } from "@/db";
import { classArms, classSubjects, schoolClasses, subjects } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";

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
      .from(subjects).where(or(isNull(subjects.campusId), eq(subjects.campusId, identity.campus.id))).orderBy(asc(subjects.name)),
    db.select({ classArmId: classSubjects.classArmId, subjectId: classSubjects.subjectId, active: classSubjects.active })
      .from(classSubjects).innerJoin(classArms, eq(classSubjects.classArmId, classArms.id)).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id))
      .where(eq(schoolClasses.campusId, identity.campus.id)),
  ]);

  return (
    <main className="workspace-page">
      <aside className="workspace-sidebar"><Link className="workspace-sidebar__brand" href="/"><SchoolWordmark compact /></Link><div className="workspace-sidebar__campus"><span>{identity.campus.division} division</span><strong>{identity.campus.name}</strong></div><nav aria-label="Campus workspace"><Link className="workspace-nav-link" href={`/portal/${slug}/dashboard`}><span>◈</span> Overview</Link><Link className="workspace-nav-link" href={`/portal/${slug}/dashboard/students`}><span>♧</span> Students</Link><Link className="workspace-nav-link workspace-nav-link--active" href={`/portal/${slug}/dashboard/classes`}><span>▦</span> Classes & subjects</Link><Link className="workspace-nav-link" href={`/portal/${slug}/dashboard/admissions`}><span>✉</span> Admissions</Link></nav><div className="workspace-sidebar__bottom"><p>Subject allocation changes preserve all saved historical results.</p><LogoutButton /></div></aside>
      <section className="workspace-main"><header className="workspace-topbar"><div><span className="workspace-topbar__crumb"><Link href={`/portal/${slug}/dashboard`}>{identity.campus.name}</Link> <span> / </span> Classes & subjects</span><p>Campus academic structure</p></div><Link href="/" className="workspace-topbar__public">View public website ↗</Link></header><div className="workspace-content"><div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Academic management</p><h1>Classes & subjects.</h1><p>Configure class arms and tick the subjects taught in each one.</p></div><Link className="button button--burgundy" href={`/api/cbt/lan-package?campus=${encodeURIComponent(slug)}`}>Download LAN CBT bundle <span aria-hidden="true">↓</span></Link></div><AcademicManager initialArms={arms} initialSubjects={campusSubjects} initialAllocations={allocations} campus={slug} /></div></section>
    </main>
  );
}
