import Link from "next/link";
import { SchoolWordmark } from "@/components/school-mark";
import { ensureDefaultCampuses } from "@/lib/default-campuses";

export const dynamic = "force-dynamic";

export default async function PortalSelectionPage() {
  const campuses = await ensureDefaultCampuses();
  return (
    <main className="portal-page">
      <div className="portal-page__top"><Link href="/"><SchoolWordmark /></Link><Link className="portal-back" href="/">← Back to school website</Link></div>
      <div className="portal-selection page-width">
        <div className="portal-selection__intro"><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Princeton Schools online</p><h1>Welcome to<br /><em>your school portal.</em></h1><p>Choose the campus you belong to. Your sign-in is checked against your assigned school role before any records are shown.</p></div>
        <div className="portal-campus-grid">
          {campuses.map((campus, index) => (
            <article className="portal-campus-card" key={campus.id}>
              <span className="portal-campus-card__number">0{index + 1}</span><span className="portal-campus-card__icon" aria-hidden="true">{campus.division === "nursery" ? "✿" : campus.division === "primary" ? "✳" : "⌑"}</span>
              <p className="portal-campus-card__eyebrow">{campus.division} division</p><h2>{campus.name}</h2><p>{campus.description}</p>
              <Link className="button button--burgundy" href={`/portal/${campus.slug}/login`}>Continue to sign in <span aria-hidden="true">→</span></Link>
            </article>
          ))}
        </div>
        <div className="portal-selection__admin"><div><span className="portal-selection__admin-mark">✦</span><span><strong>School-wide administrator?</strong><small>Use the protected central administration sign-in.</small></span></div><Link href="/portal/super-admin/login">Super Admin sign in <span aria-hidden="true">→</span></Link></div>
        <p className="portal-selection__help">Need help signing in? Please contact your campus office. Portal access is available only to accounts assigned by the school.</p>
        <div className="portal-offline-entry"><span>Already downloaded a school exam package?</span><Link href="/cbt-offline.html">Open the offline CBT runner <span aria-hidden="true">→</span></Link></div>
      </div>
    </main>
  );
}
