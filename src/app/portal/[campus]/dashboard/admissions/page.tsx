import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { AdmissionInbox } from "@/components/admission-inbox";
import { LogoutButton } from "@/components/logout-button";
import { SchoolWordmark } from "@/components/school-mark";
import { db } from "@/db";
import { admissionEnquiries } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

export default async function CampusAdmissionsPage({ params }: { params: Promise<{ campus: string }> }) {
  const { campus: slug } = await params;
  const identity = await getPortalIdentity({ campusSlug: slug });
  if (!identity) redirect(`/portal/${slug}/login`);
  if (identity.profile.forcePasswordChange) redirect(`/portal/change-password?campus=${encodeURIComponent(slug)}`);
  if (!identity.campus) redirect("/portal/super-admin/dashboard");
  if (identity.role !== "super_admin" && identity.role !== "head_of_campus" && identity.role !== "campus_admin") redirect(`/portal/${slug}/dashboard`);

  const entries = await db.select().from(admissionEnquiries)
    .where(eq(admissionEnquiries.campusId, identity.campus.id))
    .orderBy(desc(admissionEnquiries.createdAt)).limit(250);
  const safeEntries = entries.map((entry) => ({
    ...entry,
    dateOfBirth: entry.dateOfBirth,
    createdAt: entry.createdAt.toISOString(),
    interviewAt: entry.interviewAt?.toISOString() ?? null,
  }));

  return (
    <main className="workspace-page">
      <aside className="workspace-sidebar"><Link className="workspace-sidebar__brand" href="/"><SchoolWordmark compact /></Link><div className="workspace-sidebar__campus"><span>{identity.campus.division} division</span><strong>{identity.campus.name}</strong></div><nav aria-label="Campus workspace"><Link className="workspace-nav-link" href={`/portal/${slug}/dashboard`}><span>◈</span> Overview</Link><Link className="workspace-nav-link workspace-nav-link--active" href={`/portal/${slug}/dashboard/admissions`}><span>✉</span> Admissions <b>{entries.filter((entry) => entry.status === "new").length}</b></Link></nav><div className="workspace-sidebar__bottom"><p>Enquiries shown here were submitted for this campus.</p><LogoutButton /></div></aside>
      <section className="workspace-main">
        <header className="workspace-topbar"><div><span className="workspace-topbar__crumb"><Link href={`/portal/${slug}/dashboard`}>{identity.campus.name}</Link> <span> / </span> Admissions</span><p>Campus admissions inbox</p></div><Link href="/" className="workspace-topbar__public">View public website ↗</Link></header>
        <div className="workspace-content">
          <div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Admissions management</p><h1>Enquiries for {identity.campus.name}.</h1><p>Review applicant details, record a campus decision, schedule interviews and keep private notes.</p></div><div className="workspace-page-heading__count"><strong>{entries.length}</strong><span>total enquiries</span></div></div>
          <div className="inbox-privacy-note"><span aria-hidden="true">◈</span><p>This inbox is filtered to <strong>{identity.campus.name}</strong>. Applicant details and internal notes are not exposed through the public site.</p></div>
          <AdmissionInbox initialEnquiries={safeEntries} campus={slug} />
        </div>
      </section>
    </main>
  );
}
