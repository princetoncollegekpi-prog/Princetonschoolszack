import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/logout-button";
import { SchoolWordmark } from "@/components/school-mark";
import { db } from "@/db";
import { admissionEnquiries, campuses, staff, students } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

export default async function SuperAdminDashboardPage() {
  const identity = await getPortalIdentity({ expectedRole: "super_admin" });
  if (!identity) redirect("/portal/super-admin/login");
  if (identity.profile.forcePasswordChange) redirect("/portal/change-password?central=1");

  const [campusRows, studentCount, staffCount, admissionCount] = await Promise.all([
    db.select().from(campuses).orderBy(campuses.name),
    db.select({ value: count() }).from(students),
    db.select({ value: count() }).from(staff),
    db.select({ value: count() }).from(admissionEnquiries),
  ]);
  const summaries = await Promise.all(campusRows.map(async (campus) => {
    const [enquiries, studentRows] = await Promise.all([
      db.select({ value: count() }).from(admissionEnquiries).where(eq(admissionEnquiries.campusId, campus.id)),
      db.select({ value: count() }).from(students).where(eq(students.campusId, campus.id)),
    ]);
    return { campus, enquiries: enquiries[0]?.value ?? 0, students: studentRows[0]?.value ?? 0 };
  }));

  return (
    <main className="workspace-page">
      <aside className="workspace-sidebar"><Link className="workspace-sidebar__brand" href="/"><SchoolWordmark compact /></Link><div className="workspace-sidebar__campus"><span>Central school office</span><strong>Super Admin</strong></div><nav aria-label="Central workspace"><Link className="workspace-nav-link workspace-nav-link--active" href="/portal/super-admin/dashboard"><span>◈</span> Overview</Link><Link className="workspace-nav-link" href="/portal/super-admin/campuses"><span>▦</span> Manage campuses</Link><Link className="workspace-nav-link" href="/portal/super-admin/website"><span>✎</span> Website content</Link><Link className="workspace-nav-link" href="/portal/super-admin/lan-sync"><span>⇄</span> LAN CBT sync</Link><Link className="workspace-nav-link" href="/portal"><span>▧</span> Campus sign-in</Link></nav><div className="workspace-sidebar__bottom"><p>Central oversight · all assigned school divisions.</p><LogoutButton /></div></aside>
      <section className="workspace-main">
        <header className="workspace-topbar"><div><span className="workspace-topbar__crumb">Central administration <span> / </span> Overview</span><p>School-wide oversight</p></div><Link href="/" className="workspace-topbar__public">View public website ↗</Link></header>
        <div className="workspace-content">
          <div className="workspace-welcome"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Princeton Schools central office</p><h1>One school. Three pathways.</h1><p>Manage campus activity from one place. This overview reports only records currently in the database.</p></div><div className="workspace-welcome__seal">✦</div></div>
          <div className="workspace-stats workspace-stats--central"><article className="stat-card"><span className="stat-card__icon stat-card__icon--blue">⌂</span><p>Campuses</p><strong>{campusRows.length}</strong><small>{campusRows.filter((campus) => campus.active).length} currently active</small></article><article className="stat-card"><span className="stat-card__icon stat-card__icon--gold">♧</span><p>Students</p><strong>{studentCount[0]?.value ?? 0}</strong><small>Across active school records</small></article><article className="stat-card"><span className="stat-card__icon stat-card__icon--mint">♙</span><p>Staff</p><strong>{staffCount[0]?.value ?? 0}</strong><small>Across assigned campuses</small></article><article className="stat-card"><span className="stat-card__icon stat-card__icon--rose">✉</span><p>Admissions</p><strong>{admissionCount[0]?.value ?? 0}</strong><small>Enquiries recorded to date</small></article></div>
          <section className="workspace-panel campus-overview-panel"><div className="workspace-panel__heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Campus overview</p><h2>Three divisions, one view.</h2></div><span className="workspace-panel__symbol">▦</span></div><div className="central-campus-list">{summaries.map(({ campus, enquiries, students: countStudents }, index) => <article className="central-campus-row" key={campus.id}><span className="central-campus-row__index">0{index + 1}</span><span className={`central-campus-row__mark central-campus-row__mark--${campus.division}`}>{campus.division === "nursery" ? "✿" : campus.division === "primary" ? "✳" : "⌑"}</span><div className="central-campus-row__identity"><strong>{campus.name}</strong><span>{campus.address}</span></div><div className="central-campus-row__metric"><strong>{countStudents}</strong><span>students</span></div><div className="central-campus-row__metric"><strong>{enquiries}</strong><span>enquiries</span></div><Link href={`/portal/${campus.slug}/dashboard`} className="central-campus-row__link">View campus <span aria-hidden="true">→</span></Link></article>)}</div></section>
          <div className="workspace-footnote workspace-footnote--central"><span>◈</span><p>Campus data remains separately scoped for campus staff. Only this Super Admin overview aggregates records across divisions.</p></div>
        </div>
      </section>
    </main>
  );
}
