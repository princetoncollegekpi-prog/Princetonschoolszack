import { redirect } from "next/navigation";
import { CampusShell } from "@/components/campus-shell";
import { CommunicationBook } from "@/components/communication-book";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

export default async function CommunicationPage({ params }: { params: Promise<{ campus: string }> }) {
  const { campus: slug } = await params;
  const me = await getPortalIdentity({ campusSlug: slug });
  if (!me?.campus) redirect(`/portal/${slug}/login`);
  if (me.profile.forcePasswordChange) redirect(`/portal/change-password?campus=${encodeURIComponent(slug)}`);
  if (!["super_admin", "head_of_campus", "campus_admin", "teacher"].includes(me.role)) redirect(`/portal/${slug}/dashboard`);
  return (
    <CampusShell slug={slug} campus={me.campus} role={me.role} active="communication" pageLabel="Communication book" pageSubtitle={me.campus.name}>
      <div className="workspace-content score-entry"><h1>Communication book</h1><CommunicationBook campus={slug} /></div>
    </CampusShell>
  );
}
