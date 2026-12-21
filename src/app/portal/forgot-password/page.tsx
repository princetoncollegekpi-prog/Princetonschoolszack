import { PortalAuthShell } from "@/components/portal-auth-shell";
import { PasswordResetRequestForm } from "@/components/password-recovery-forms";

export default function ForgotPasswordPage() {
  return (
    <PortalAuthShell
      crest="↻"
      eyebrow="Account recovery"
      heading={<>Let’s get<br /><em>you back in.</em></>}
      intro="Enter the email address connected to your school account. If it matches, Supabase Auth will send a secure recovery link."
    >
      <PasswordResetRequestForm />
    </PortalAuthShell>
  );
}
