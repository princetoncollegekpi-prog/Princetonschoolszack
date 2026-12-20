import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/logout-button";
import { SchoolWordmark } from "@/components/school-mark";
import { StaffManager } from "@/components/staff-manager";
import { TeacherAssignmentManager } from "@/components/teacher-assignment-manager";
import { db } from "@/db";
import { staff } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

export default async function CampusStaffPage({ params }: { params: Promise<{ campus: string }> }) {
  const { campus: slug } = await params;
  const identity = await getPortalIdentity({ campusSlug: slug });
  if (!identity) redirect(`/portal/${slug}/login`);
  if (identity.profile.forcePasswordChange) redirect(`/portal/change-password?campus=${encodeURIComponent(slug)}`);
  if (!identity.campus) redirect("/portal/super-admin/dashboard");
  if (identity.role !== "super_admin" && identity.role !== "head_of_campus" && identity.role !== "campus_admin") redirect(`/portal/${slug}/dashboard`);
  const staffRows = await db.select({ id: staff.id, staffNumber: staff.staffNumber, fullName: staff.fullName, contactEmail: staff.contactEmail, contactPhone: staff.contactPhone, department: staff.department, designation: staff.designation, employmentDate: staff.employmentDate, active: staff.active, profileId: staff.profileId }).from(staff).where(eq(staff.campusId, identity.campus.id)).orderBy(asc(staff.fullName), asc(staff.staffNumber));

  return (
    <main className="workspace-page">
      <aside className="workspace-sidebar"><Link className="workspace-sidebar__brand" href="/"><SchoolWordmark compact /></Link><div className="workspace-sidebar__campus"><span>{identity.campus.division} division</span><strong>{identity.campus.name}</strong></div><nav aria-label="Campus workspace"><Link className="workspace-nav-link" href={`/portal/${slug}/dashboard`}><span>◈</span> Overview</Link><Link className="workspace-nav-link" href={`/portal/${slug}/dashboard/students`}><span>♧</span> Students</Link><Link className="workspace-nav-link" href={`/portal/${slug}/dashboard/staff`}><span>♙</span> Staff</Link><Link className="workspace-nav-link" href={`/portal/${slug}/dashboard/classes`}><span>▦</span> Classes & subjects</Link><Link className="workspace-nav-link" href={`/portal/${slug}/dashboard/cbt`}><span>⌑</span> Question bank & CBT</Link></nav><div className="workspace-sidebar__bottom"><p>Contact records are campus-scoped; account linking is managed separately.</p><LogoutButton /></div></aside>
      <section className="workspace-main"><header className="workspace-topbar"><div><span className="workspace-topbar__crumb"><Link href={`/portal/${slug}/dashboard`}>{identity.campus.name}</Link> <span> / </span> Staff</span><p>Staff directory</p></div><Link href="/" className="workspace-topbar__public">View public website ↗</Link></header><div className="workspace-content"><div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Staff management</p><h1>Campus staff directory.</h1><p>Register staff individually or import a CSV roster in one batch.</p></div><div className="workspace-page-heading__count"><strong>{staffRows.length}</strong><span>staff records</span></div></div><div className="inbox-privacy-note"><span aria-hidden="true">◈</span><p>Bulk directory records do not create login credentials. Staff who need portal access must also be provisioned in Supabase Auth and linked to a profile/role through a restricted account workflow.</p></div><StaffManager campus={slug} /><TeacherAssignmentManager campus={slug} /></div></section>
    </main>
  );
}
