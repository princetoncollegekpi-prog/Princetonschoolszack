import { redirect } from "next/navigation";
import { AttendanceRegister } from "@/components/attendance-register";
import { CampusShell } from "@/components/campus-shell";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

export default async function AttendancePage({ params }: { params: Promise<{ campus: string }> }) {
  const { campus: slug } = await params;
  const me = await getPortalIdentity({ campusSlug: slug });
  if (!me) redirect(`/portal/${slug}/login`);
  if (me.profile.forcePasswordChange) redirect(`/portal/change-password?campus=${encodeURIComponent(slug)}`);
  if (!me.campus) redirect("/portal/super-admin/dashboard");
  if (!["super_admin", "head_of_campus", "campus_admin", "teacher"].includes(me.role)) redirect(`/portal/${slug}/dashboard`);
  return (
    <CampusShell slug={slug} campus={me.campus} role={me.role} active="attendance" pageLabel="Attendance" pageSubtitle={me.campus.name}>
      <div className="workspace-content"><div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Class register</p><h1>Daily attendance.</h1></div></div><AttendanceRegister campus={slug} /></div>
    </CampusShell>
  );
}
