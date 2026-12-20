import Link from "next/link";
import { asc } from "drizzle-orm";
import { redirect } from "next/navigation";
import { CampusManager } from "@/components/campus-manager";
import { LogoutButton } from "@/components/logout-button";
import { SchoolWordmark } from "@/components/school-mark";
import { db } from "@/db";
import { campuses } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

export default async function SuperAdminCampusesPage() {
  const identity = await getPortalIdentity({ expectedRole: "super_admin" });
  if (!identity) redirect("/portal/super-admin/login");
  if (identity.profile.forcePasswordChange) redirect("/portal/change-password?central=1");
  const records = await db.select().from(campuses).orderBy(asc(campuses.name));

  return (
    <main className="workspace-page">
      <aside className="workspace-sidebar"><Link className="workspace-sidebar__brand" href="/"><SchoolWordmark compact /></Link><div className="workspace-sidebar__campus"><span>Central school office</span><strong>Super Admin</strong></div><nav aria-label="Central workspace"><Link className="workspace-nav-link" href="/portal/super-admin/dashboard"><span>◈</span> Overview</Link><Link className="workspace-nav-link workspace-nav-link--active" href="/portal/super-admin/campuses"><span>▦</span> Campuses</Link><Link className="workspace-nav-link" href="/portal/super-admin/website"><span>✎</span> Website content</Link></nav><div className="workspace-sidebar__bottom"><p>Only the Super Admin can manage campus configuration.</p><LogoutButton /></div></aside>
      <section className="workspace-main"><header className="workspace-topbar"><div><span className="workspace-topbar__crumb"><Link href="/portal/super-admin/dashboard">Central administration</Link> <span> / </span> Campuses</span><p>Campus configuration</p></div><Link href="/" className="workspace-topbar__public">View public website ↗</Link></header><div className="workspace-content"><div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Central administration</p><h1>Manage campuses.</h1><p>Update public information, admissions routing and active status for each school division.</p></div></div><div className="inbox-privacy-note"><span aria-hidden="true">◈</span><p>For each campus, configure its Head of Campus admissions address. Public enquiries are routed only to the selected campus contact.</p></div><CampusManager initialCampuses={records} /></div></section>
    </main>
  );
}
