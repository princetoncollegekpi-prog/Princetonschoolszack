import Link from "next/link";
import { redirect } from "next/navigation";
import { CbtManager } from "@/components/cbt-manager";
import { LogoutButton } from "@/components/logout-button";
import { SchoolWordmark } from "@/components/school-mark";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

export default async function CampusCbtPage({ params }: { params: Promise<{ campus: string }> }) {
  const { campus: slug } = await params;
  const identity = await getPortalIdentity({ campusSlug: slug });
  if (!identity) redirect(`/portal/${slug}/login`);
  if (identity.profile.forcePasswordChange) redirect(`/portal/change-password?campus=${encodeURIComponent(slug)}`);
  if (!identity.campus) redirect("/portal/super-admin/dashboard");
  if (identity.role !== "super_admin" && identity.role !== "head_of_campus" && identity.role !== "campus_admin" && identity.role !== "teacher") redirect(`/portal/${slug}/dashboard`);

  return (
    <main className="workspace-page">
      <aside className="workspace-sidebar"><Link className="workspace-sidebar__brand" href="/"><SchoolWordmark compact /></Link><div className="workspace-sidebar__campus"><span>{identity.campus.division} division</span><strong>{identity.campus.name}</strong></div><nav aria-label="Campus workspace"><Link className="workspace-nav-link" href={`/portal/${slug}/dashboard`}><span>◈</span> Overview</Link><Link className="workspace-nav-link" href={`/portal/${slug}/dashboard/classes`}><span>▦</span> Classes & subjects</Link><Link className="workspace-nav-link workspace-nav-link--active" href={`/portal/${slug}/dashboard/cbt`}><span>⌑</span> Question bank & CBT</Link><Link className="workspace-nav-link" href={`/portal/${slug}/dashboard/students`}><span>♧</span> Students</Link></nav><div className="workspace-sidebar__bottom"><p>Correct answers stay in the protected key table and are not included in student question responses.</p><LogoutButton /></div></aside>
      <section className="workspace-main"><header className="workspace-topbar"><div><span className="workspace-topbar__crumb"><Link href={`/portal/${slug}/dashboard`}>{identity.campus.name}</Link> <span> / </span> Question bank & CBT</span><p>Teacher and campus exam management</p></div><Link href={`/api/cbt/lan-package?campus=${encodeURIComponent(slug)}`} className="workspace-topbar__public">Download LAN bundle ↓</Link></header><div className="workspace-content"><div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Computer-based testing</p><h1>Question banks & exams.</h1><p>Bulk-load question batches, assign a bank to a class arm, create a unique exam code and publish after answer-key validation.</p></div></div><CbtManager campus={slug} /></div></section>
    </main>
  );
}
