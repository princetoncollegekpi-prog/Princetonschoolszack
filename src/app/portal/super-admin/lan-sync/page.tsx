import Link from "next/link";
import { asc } from "drizzle-orm";
import { redirect } from "next/navigation";
import { LanSyncConsole } from "@/components/lan-sync-console";
import { LogoutButton } from "@/components/logout-button";
import { SchoolWordmark } from "@/components/school-mark";
import { db } from "@/db";
import { campuses } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

export default async function LanSyncPage() {
  const identity = await getPortalIdentity({ expectedRole: "super_admin" });
  if (!identity) redirect("/portal/super-admin/login");
  if (identity.profile.forcePasswordChange) redirect("/portal/change-password?central=1");
  const records = await db.select({ id: campuses.id, slug: campuses.slug, name: campuses.name, division: campuses.division, active: campuses.active }).from(campuses).orderBy(asc(campuses.name));

  return (
    <main className="workspace-page">
      <aside className="workspace-sidebar"><Link className="workspace-sidebar__brand" href="/"><SchoolWordmark compact /></Link><div className="workspace-sidebar__campus"><span>Central school office</span><strong>Super Admin</strong></div><nav aria-label="Central workspace"><Link className="workspace-nav-link" href="/portal/super-admin/dashboard"><span>◈</span> Overview</Link><Link className="workspace-nav-link" href="/portal/super-admin/campuses"><span>▦</span> Campuses</Link><Link className="workspace-nav-link" href="/portal/super-admin/website"><span>✎</span> Website content</Link><Link className="workspace-nav-link workspace-nav-link--active" href="/portal/super-admin/lan-sync"><span>⇄</span> LAN CBT sync</Link></nav><div className="workspace-sidebar__bottom"><p>Signed packages protect question and result integrity.</p><LogoutButton /></div></aside>
      <section className="workspace-main"><header className="workspace-topbar"><div><span className="workspace-topbar__crumb"><Link href="/portal/super-admin/dashboard">Central administration</Link> <span> / </span> LAN CBT</span><p>Exam package and result synchronization</p></div><Link href="/" className="workspace-topbar__public">View public website ↗</Link></header><div className="workspace-content"><div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Offline CBT operations</p><h1>School LAN synchronization.</h1><p>Prepare each campus’s package while online, run the exam on the local Wi-Fi server, then import signed results when internet returns.</p></div></div><LanSyncConsole campuses={records} /></div></section>
    </main>
  );
}
