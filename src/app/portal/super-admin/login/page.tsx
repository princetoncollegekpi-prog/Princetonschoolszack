import Link from "next/link";
import { SuperAdminLoginForm } from "@/components/portal-login-form";
import { SchoolWordmark } from "@/components/school-mark";

export default function SuperAdminLoginPage() {
  return (
    <main className="portal-login-page">
      <div className="portal-login-page__brand"><Link href="/"><SchoolWordmark /></Link><Link href="/portal" className="portal-back">← Back to portal selection</Link></div>
      <div className="portal-login-card portal-login-card--central">
        <div className="portal-login-card__crest"><span>✦</span></div>
        <p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Central administration</p>
        <h1>School-wide<br /><em>control room.</em></h1>
        <p className="portal-login-card__intro">This restricted entry is for the single Super Admin provisioned through the secure one-time bootstrap.</p>
        <SuperAdminLoginForm />
        <div className="portal-login-card__secure"><span aria-hidden="true">◈</span><span>Protected access<br /><small>Campus staff cannot create or grant Super Admin privileges.</small></span></div>
      </div>
      <p className="portal-login-page__footer">Princeton Schools · The Spirit of Achievement</p>
    </main>
  );
}
