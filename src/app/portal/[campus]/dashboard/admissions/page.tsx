import { desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { AdmissionInbox } from "@/components/admission-inbox";
import { db } from "@/db";
import { admissionEnquiries } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";
import { CampusShell } from "@/components/campus-shell";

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
    <CampusShell slug={slug} campus={identity.campus} role={identity.role} active="admissions" pageLabel="Admissions" pageSubtitle="Campus admissions inbox">
        <div className="workspace-content">
          <div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Admissions management</p><h1>Enquiries for {identity.campus.name}.</h1><p>Review applicant details, record a campus decision, schedule interviews and keep private notes.</p></div><div className="workspace-page-heading__count"><strong>{entries.length}</strong><span>total enquiries</span></div></div>
          <div className="inbox-privacy-note"><span aria-hidden="true">◈</span><p>This inbox is filtered to <strong>{identity.campus.name}</strong>. Applicant details and internal notes are not exposed through the public site.</p></div>
          <AdmissionInbox initialEnquiries={safeEntries} campus={slug} />
        </div>
      </CampusShell>
  );
}
