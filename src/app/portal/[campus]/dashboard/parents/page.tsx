import { redirect } from "next/navigation";
import { CampusShell, isCampusManager } from "@/components/campus-shell";
import { ParentManager } from "@/components/parent-manager";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

export default async function ParentsPage({ params }: { params: Promise<{ campus: string }> }) {
  const { campus: slug } = await params;
  const me = await getPortalIdentity({ campusSlug: slug });
  if (!me) redirect(`/portal/${slug}/login`);
  if (me.profile.forcePasswordChange) redirect(`/portal/change-password?campus=${encodeURIComponent(slug)}`);
  if (!me.campus) redirect("/portal/super-admin/dashboard");
  if (!isCampusManager(me.role)) redirect(`/portal/${slug}/dashboard`);
  return (
    <CampusShell slug={slug} campus={me.campus} role={me.role} active="parents" pageLabel="Parents" pageSubtitle={me.campus.name}>
      <div className="workspace-content"><div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Family access</p><h1>Parents and guardians.</h1><p>Siblings who share a parent email appear together. A parent sees published report cards and attendance for their own children only.</p></div></div><ParentManager campus={slug} /></div>
    </CampusShell>
  );
}
