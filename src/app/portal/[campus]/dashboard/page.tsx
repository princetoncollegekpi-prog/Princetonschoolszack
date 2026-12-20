import Link from "next/link";
import { and, count, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/logout-button";
import { SchoolWordmark } from "@/components/school-mark";
import { db } from "@/db";
import { admissionEnquiries, classArms, schoolClasses, staff, students } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

export default async function CampusDashboardPage({ params }: { params: Promise<{ campus: string }> }) {
  const { campus: slug } = await params;
  const identity = await getPortalIdentity({ campusSlug: slug });
  if (!identity) redirect(`/portal/${slug}/login`);
  if (identity.profile.forcePasswordChange) redirect(`/portal/change-password?campus=${encodeURIComponent(slug)}`);
  if (!identity.campus) redirect("/portal/super-admin/dashboard");
  const campus = identity.campus;
  const canManageCampus = identity.role === "super_admin" || identity.role === "head_of_campus" || identity.role === "campus_admin";
  if (!canManageCampus) {
    return (
      <main className="portal-login-page">
        <div className="portal-login-card">
          <p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Account verified</p>
          <h1>Welcome, {identity.profile.fullName.split(" ")[0]}.</h1>
          <p className="portal-login-card__intro">Your account is assigned to {campus.name}. Personal student, parent and teacher workspaces are being enabled in a later rollout. No other student or campus records are shown here.</p>
          {identity.role === "student" && <Link className="button button--burgundy" href="/cbt-offline.html">Open offline CBT runner <span aria-hidden="true">→</span></Link>}
          <LogoutButton />
        </div>
      </main>
    );
  }

  const [studentResult, staffResult, enquiryResult, classesResult, newAdmissions] = await Promise.all([
    db.select({ value: count() }).from(students).where(eq(students.campusId, campus.id)),
    db.select({ value: count() }).from(staff).where(eq(staff.campusId, campus.id)),
    db.select({ value: count() }).from(admissionEnquiries).where(eq(admissionEnquiries.campusId, campus.id)),
    db.select({ value: count() }).from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id)).where(eq(schoolClasses.campusId, campus.id)),
    db.select({ value: count() }).from(admissionEnquiries).where(and(eq(admissionEnquiries.campusId, campus.id), eq(admissionEnquiries.status, "new"))),
  ]);
  const canManageAdmissions = identity.role === "super_admin" || identity.role === "head_of_campus" || identity.role === "campus_admin";

  return (
    <main className="workspace-page">
      <aside className="workspace-sidebar">
        <Link className="workspace-sidebar__brand" href="/"><SchoolWordmark compact /></Link>
        <div className="workspace-sidebar__campus"><span>{campus.division} division</span><strong>{campus.name}</strong></div>
        <nav aria-label="Campus workspace">
          <Link className="workspace-nav-link workspace-nav-link--active" href={`/portal/${slug}/dashboard`}><span>◈</span> Overview</Link>
          <Link className="workspace-nav-link" href={`/portal/${slug}/dashboard/my-class`}><span>♧</span> My class & slips</Link>
          {canManageAdmissions && <Link className="workspace-nav-link" href={`/portal/${slug}/dashboard/students`}><span>♙</span> Students</Link>}
          {canManageAdmissions && <Link className="workspace-nav-link" href={`/portal/${slug}/dashboard/staff`}><span>♙</span> Staff</Link>}
          {canManageAdmissions && <Link className="workspace-nav-link" href={`/portal/${slug}/dashboard/classes`}><span>▦</span> Classes & subjects</Link>}
          <Link className="workspace-nav-link" href={`/portal/${slug}/dashboard/cbt`}><span>⌑</span> Question bank & CBT</Link>
          {canManageAdmissions && <Link className="workspace-nav-link" href={`/portal/${slug}/dashboard/admissions`}><span>✉</span> Admissions <b>{newAdmissions[0]?.value ?? 0}</b></Link>}
        </nav>
        <div className="workspace-sidebar__bottom"><p>Access is limited to your assigned campus and role.</p><LogoutButton /></div>
      </aside>
      <section className="workspace-main">
        <header className="workspace-topbar"><div><span className="workspace-topbar__crumb">Campus workspace <span> / </span> Overview</span><p>{campus.name} · {identity.role.replaceAll("_", " ")}</p></div><Link href="/" className="workspace-topbar__public">View public website ↗</Link></header>
        <div className="workspace-content">
          <div className="workspace-welcome"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Good to see you</p><h1>Welcome, {identity.profile.fullName.split(" ")[0]}.</h1><p>Here is the current picture for {campus.name}. These numbers come from this campus’s records.</p></div><div className="workspace-welcome__seal">{campus.division === "nursery" ? "✿" : campus.division === "primary" ? "✳" : "⌑"}</div></div>
          <div className="workspace-stats">
            <article className="stat-card"><span className="stat-card__icon stat-card__icon--blue">♧</span><p>Students</p><strong>{studentResult[0]?.value ?? 0}</strong><small>Active campus records</small></article>
            <article className="stat-card"><span className="stat-card__icon stat-card__icon--gold">♙</span><p>Staff</p><strong>{staffResult[0]?.value ?? 0}</strong><small>Assigned to this campus</small></article>
            <article className="stat-card"><span className="stat-card__icon stat-card__icon--rose">✉</span><p>Admission enquiries</p><strong>{enquiryResult[0]?.value ?? 0}</strong><small>{newAdmissions[0]?.value ?? 0} new / awaiting review</small></article>
            <article className="stat-card"><span className="stat-card__icon stat-card__icon--mint">▦</span><p>Class arms</p><strong>{classesResult[0]?.value ?? 0}</strong><small>Configured for this campus</small></article>
          </div>
          <div className="workspace-panels">
            <section className="workspace-panel workspace-panel--feature"><div className="workspace-panel__heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Admissions</p><h2>Every enquiry starts a conversation.</h2></div><span className="workspace-panel__symbol">✦</span></div><p>Review the applicants who have selected {campus.name}, follow up with a family and keep the campus’s admissions team in the loop.</p>{canManageAdmissions ? <Link className="button button--burgundy" href={`/portal/${slug}/dashboard/admissions`}>Open admissions inbox <span aria-hidden="true">→</span></Link> : <span className="workspace-permission-note">Your current role does not have access to applicant records.</span>}</section>
            <section className="workspace-panel"><div className="workspace-panel__heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Campus access</p><h2>Your scope</h2></div></div><p className="campus-scope-name">{campus.name}</p><p>Signed in as <strong>{identity.profile.fullName}</strong>. Campus records are served only after the server confirms this account’s campus assignment.</p><div className="workspace-panel__footer"><span className="scope-lock">◈ Secure campus scope</span><span>{identity.role.replaceAll("_", " ")}</span></div></section>
          </div>
          <p className="workspace-footnote">Need to change campus access or your role? Contact the Super Admin. Changes to student and academic records are recorded for accountability.</p>
        </div>
      </section>
    </main>
  );
}
