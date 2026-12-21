import { asc } from "drizzle-orm";
import { redirect } from "next/navigation";
import { CampusManager } from "@/components/campus-manager";
import { db } from "@/db";
import { campuses } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";
import { SuperAdminShell } from "@/components/super-admin-shell";

export const dynamic = "force-dynamic";

export default async function SuperAdminCampusesPage() {
  const identity = await getPortalIdentity({ expectedRole: "super_admin" });
  if (!identity) redirect("/portal/super-admin/login");
  if (identity.profile.forcePasswordChange) redirect("/portal/change-password?central=1");
  const records = await db.select().from(campuses).orderBy(asc(campuses.name));

  return (
    <SuperAdminShell active="campuses" pageLabel="Campuses" pageSubtitle="Campus configuration">
        <div className="workspace-content"><div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Central administration</p><h1>Manage campuses.</h1><p>Update public information, admissions routing and active status for each school division.</p></div></div><div className="inbox-privacy-note"><span aria-hidden="true">◈</span><p>For each campus, configure its Head of Campus admissions address. Public enquiries are routed only to the selected campus contact.</p></div><CampusManager initialCampuses={records} /></div></SuperAdminShell>
  );
}
