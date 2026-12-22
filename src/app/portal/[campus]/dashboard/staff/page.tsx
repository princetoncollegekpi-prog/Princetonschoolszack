import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { StaffManager } from "@/components/staff-manager";
import { TeacherAssignmentManager } from "@/components/teacher-assignment-manager";
import { StaffAccessManager } from "@/components/staff-access-manager";
import { db } from "@/db";
import { staff } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";
import { StaffPasswords } from "@/components/staff-passwords";
import { CampusShell } from "@/components/campus-shell";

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
    <CampusShell slug={slug} campus={identity.campus} role={identity.role} active="staff" pageLabel="Staff" pageSubtitle="Staff directory">
        <div className="workspace-content"><div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Staff management</p><h1>Campus staff directory.</h1><p>Register staff individually or import a CSV roster in one batch.</p></div><div className="workspace-page-heading__count"><strong>{staffRows.length}</strong><span>staff records</span></div></div><div className="inbox-privacy-note"><span aria-hidden="true">◈</span><p>Imported staff records have no login until you give them a role under Logins and roles.</p></div><StaffManager campus={slug} /><StaffAccessManager campus={slug} /><StaffPasswords campus={slug} /><TeacherAssignmentManager campus={slug} /></div></CampusShell>
  );
}
