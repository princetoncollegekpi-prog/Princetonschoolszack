import Link from "next/link";
import { PasswordResetRequestForm } from "@/components/password-recovery-forms";
import { SchoolWordmark } from "@/components/school-mark";

export default function ForgotPasswordPage() {
  return (
    <main className="portal-login-page">
      <div className="portal-login-page__brand"><Link href="/"><SchoolWordmark /></Link><Link href="/portal" className="portal-back">← Back to portal</Link></div>
      <div className="portal-login-card">
        <div className="portal-login-card__crest"><span>↻</span></div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Account recovery</p>
        <h1>Let’s get<br /><em>you back in.</em></h1>
        <p className="portal-login-card__intro">Enter the email address connected to your school account. If it matches, Supabase Auth will send a secure recovery link.</p>
        <PasswordResetRequestForm />
      </div>
      <p className="portal-login-page__footer">Princeton Schools · The Spirit of Achievement</p>
    </main>
  );
}
