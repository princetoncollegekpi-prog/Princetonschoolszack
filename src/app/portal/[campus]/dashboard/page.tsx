import Link from "next/link";
import { and, count, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { CampusShell, isCampusManager } from "@/components/campus-shell";
import { LogoutButton } from "@/components/logout-button";
import { PortalAuthShell } from "@/components/portal-auth-shell";
import { db } from "@/db";
import { admissionEnquiries, classArms, schoolClasses, staff, students } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";
import { parentHomePath } from "@/lib/portal-routes";

export const dynamic = "force-dynamic";

export default async function CampusDashboardPage({ params }: { params: Promise<{ campus: string }> }) {
  const { campus: slug } = await params;
  const identity = await getPortalIdentity({ campusSlug: slug });
  if (!identity) redirect(`/portal/${slug}/login`);
  if (identity.profile.forcePasswordChange) redirect(`/portal/change-password?campus=${encodeURIComponent(slug)}`);
  if (!identity.campus) redirect("/portal/super-admin/dashboard");
  const campus = identity.campus;
  if (identity.role === "parent") redirect(parentHomePath(slug));
  const canManageCampus = isCampusManager(identity.role);
  if (identity.role === "teacher") {
    return (
      <CampusShell slug={slug} campus={campus} role={identity.role} active="overview" pageLabel="Overview" pageSubtitle={`${campus.name} · teacher`}>
        <div className="workspace-content">
          <div className="workspace-welcome"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Good to see you</p><h1>Welcome, {identity.profile.fullName.split(" ")[0]}.</h1><p>Open your class register and login slips, or manage question banks and exams for the classes assigned to you.</p></div><div className="workspace-welcome__seal">{campus.division === "nursery" ? "✿" : campus.division === "primary" ? "✳" : "⌑"}</div></div>
          <div className="workspace-panels">
            <section className="workspace-panel workspace-panel--feature"><div className="workspace-panel__heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />My class</p><h2>Students & login slips.</h2></div><span className="workspace-panel__symbol">♧</span></div><p>View your assigned students and print the login slips used for online and LAN CBT sign-in.</p><Link className="button button--burgundy" href={`/portal/${slug}/dashboard/my-class`}>Open my class <span aria-hidden="true">→</span></Link></section>
            <section className="workspace-panel"><div className="workspace-panel__heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Computer-based tests</p><h2>Question bank & CBT</h2></div></div><p>Create question banks, set exams and publish them for your class arms.</p><Link className="button button--burgundy" href={`/portal/${slug}/dashboard/cbt`}>Open question bank <span aria-hidden="true">→</span></Link></section>
          </div>
        </div>
      </CampusShell>
    );
  }
  if (!canManageCampus) {
    return (
      <PortalAuthShell
        backHref={`/portal/${slug}/login`}
        backLabel="← Back to sign in"
        crest="◈"
        eyebrow="Account verified"
        heading={<>Welcome, {identity.profile.fullName.split(" ")[0]}.</>}
        intro={`Your account is assigned to ${campus.name}. Personal staff workspaces are being enabled in a later rollout. No other student or campus records are shown here.`}
      >
        {identity.role === "student" && <Link className="button button--burgundy" href="/cbt-offline.html">Open offline CBT runner <span aria-hidden="true">→</span></Link>}
        <LogoutButton />
      </PortalAuthShell>
    );
  }

  const [studentResult, staffResult, enquiryResult, classesResult, newAdmissions] = await Promise.all([
    db.select({ value: count() }).from(students).where(eq(students.campusId, campus.id)),
    db.select({ value: count() }).from(staff).where(eq(staff.campusId, campus.id)),
    db.select({ value: count() }).from(admissionEnquiries).where(eq(admissionEnquiries.campusId, campus.id)),
    db.select({ value: count() }).from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id)).where(eq(schoolClasses.campusId, campus.id)),
    db.select({ value: count() }).from(admissionEnquiries).where(and(eq(admissionEnquiries.campusId, campus.id), eq(admissionEnquiries.status, "new"))),
  ]);
  const canManageAdmissions = canManageCampus;

  return (
    <CampusShell slug={slug} campus={campus} role={identity.role} active="overview" pageLabel="Overview" pageSubtitle={`${campus.name} · ${identity.role.replaceAll("_", " ")}`}>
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
      </CampusShell>
  );
}
