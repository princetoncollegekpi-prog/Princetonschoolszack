import Link from "next/link";
import { PasswordResetConfirmForm } from "@/components/password-recovery-forms";
import { SchoolWordmark } from "@/components/school-mark";

export default function ResetPasswordPage() {
  return (
    <main className="portal-login-page">
      <div className="portal-login-page__brand"><Link href="/"><SchoolWordmark /></Link></div>
      <div className="portal-login-card">
        <div className="portal-login-card__crest"><span>◈</span></div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Secure password reset</p>
        <h1>A safer<br /><em>fresh start.</em></h1>
        <p className="portal-login-card__intro">Choose a new password for your Princeton Schools account.</p>
        <PasswordResetConfirmForm />
      </div>
      <p className="portal-login-page__footer">Princeton Schools · The Spirit of Achievement</p>
    </main>
  );
}
