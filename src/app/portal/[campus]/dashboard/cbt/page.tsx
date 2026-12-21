import { redirect } from "next/navigation";
import { CbtManager } from "@/components/cbt-manager";
import { getPortalIdentity } from "@/lib/portal-auth";
import { CampusShell } from "@/components/campus-shell";

export const dynamic = "force-dynamic";

export default async function CampusCbtPage({ params }: { params: Promise<{ campus: string }> }) {
  const { campus: slug } = await params;
  const identity = await getPortalIdentity({ campusSlug: slug });
  if (!identity) redirect(`/portal/${slug}/login`);
  if (identity.profile.forcePasswordChange) redirect(`/portal/change-password?campus=${encodeURIComponent(slug)}`);
  if (!identity.campus) redirect("/portal/super-admin/dashboard");
  if (identity.role !== "super_admin" && identity.role !== "head_of_campus" && identity.role !== "campus_admin" && identity.role !== "teacher") redirect(`/portal/${slug}/dashboard`);

  return (
    <CampusShell slug={slug} campus={identity.campus} role={identity.role} active="cbt" pageLabel="Question bank & CBT" pageSubtitle="Teacher and campus exam management" topbarAction={{ href: `/api/cbt/lan-package?campus=${encodeURIComponent(slug)}`, label: "Download LAN bundle ↓" }}>
        <div className="workspace-content"><div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Computer-based testing</p><h1>Question banks & exams.</h1><p>Bulk-load question batches, assign a bank to a class arm, create a unique exam code and publish after answer-key validation.</p></div></div><CbtManager campus={slug} /></div></CampusShell>
  );
}
