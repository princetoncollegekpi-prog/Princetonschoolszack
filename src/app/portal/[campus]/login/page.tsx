import Link from "next/link";
import { notFound } from "next/navigation";
import { PortalLoginForm } from "@/components/portal-login-form";
import { SchoolWordmark } from "@/components/school-mark";
import { ensureDefaultCampuses, getCampusBySlug } from "@/lib/default-campuses";

export const dynamic = "force-dynamic";

export default async function CampusLoginPage({ params, searchParams }: { params: Promise<{ campus: string }>; searchParams: Promise<{ role?: string }> }) {
  const [{ campus: slug }, query] = await Promise.all([params, searchParams]);
  await ensureDefaultCampuses();
  const campus = await getCampusBySlug(slug);
  if (!campus?.active) notFound();

  return (
    <main className="portal-login-page">
      <div className="portal-login-page__brand"><Link href="/"><SchoolWordmark /></Link><Link href="/portal" className="portal-back">← Choose another campus</Link></div>
      <div className="portal-login-card">
        <div className="portal-login-card__crest"><span>{campus.division === "nursery" ? "✿" : campus.division === "primary" ? "✳" : "⌑"}</span></div>
        <p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />{campus.name}</p>
        <h1>Good to have<br /><em>you back.</em></h1>
        <p className="portal-login-card__intro">Sign in with the account and campus role assigned to you by Princeton Schools.</p>
        <PortalLoginForm campus={campus.slug} initialRole={query.role} />
        <div className="portal-login-card__secure"><span aria-hidden="true">◈</span><span>Secure school access<br /><small>Your campus assignment is checked before access is granted.</small></span></div>
      </div>
      <p className="portal-login-page__footer">Princeton Schools · The Spirit of Achievement</p>
    </main>
  );
}
