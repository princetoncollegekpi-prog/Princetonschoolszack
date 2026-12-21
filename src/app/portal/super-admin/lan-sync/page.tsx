import { asc } from "drizzle-orm";
import { redirect } from "next/navigation";
import { LanSyncConsole } from "@/components/lan-sync-console";
import { db } from "@/db";
import { campuses } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";
import { SuperAdminShell } from "@/components/super-admin-shell";

export const dynamic = "force-dynamic";

export default async function LanSyncPage() {
  const identity = await getPortalIdentity({ expectedRole: "super_admin" });
  if (!identity) redirect("/portal/super-admin/login");
  if (identity.profile.forcePasswordChange) redirect("/portal/change-password?central=1");
  const records = await db.select({ id: campuses.id, slug: campuses.slug, name: campuses.name, division: campuses.division, active: campuses.active }).from(campuses).orderBy(asc(campuses.name));

  return (
    <SuperAdminShell active="lan-sync" pageLabel="LAN CBT" pageSubtitle="Exam package and result synchronization">
        <div className="workspace-content"><div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Offline CBT operations</p><h1>School LAN synchronization.</h1><p>Prepare each campus’s package while online, run the exam on the local Wi-Fi server, then import signed results when internet returns.</p></div></div><LanSyncConsole campuses={records} /></div></SuperAdminShell>
  );
}
