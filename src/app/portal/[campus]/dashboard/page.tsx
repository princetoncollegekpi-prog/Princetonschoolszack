import Link from "next/link";
import { redirect } from "next/navigation";
import { CampusShell, isCampusManager } from "@/components/campus-shell";
import { CommunicationBook } from "@/components/communication-book";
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
  if (identity.role === "teacher" || canManageCampus) {
    const tiles = [["💻", "Learning Mgt System", "classroom"], ["🧑‍💻", "Manage Assessment", "scores"], ["🗓️", "Manage Attendance", "attendance"], ["📋", "Report Card", "reports"]];
    return (
      <CampusShell slug={slug} campus={campus} role={identity.role} active="overview" pageLabel="Dashboard">
        <div className="classic__panel"><h2>Welcome To Your {canManageCampus ? "Administrative" : "Teacher"} Dashboard</h2>
          <div className="classic__tiles">{tiles.map(([icon, label, path]) => <Link key={path} href={`/portal/${slug}/dashboard/${path}`}><span aria-hidden="true">{icon}</span>{label}</Link>)}</div>
        </div>
        <div className="classic__panel"><h2>Communication Book</h2><div className="score-entry"><CommunicationBook campus={slug} /></div></div>
      </CampusShell>
    );
  }
  redirect(`/portal/${slug}/login`);
}
