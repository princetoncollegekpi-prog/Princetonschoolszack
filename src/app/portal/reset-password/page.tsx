import { PortalAuthShell } from "@/components/portal-auth-shell";
import { PasswordResetConfirmForm } from "@/components/password-recovery-forms";

export default function ResetPasswordPage() {
  return (
    <PortalAuthShell
      crest="◈"
      eyebrow="Secure password reset"
      heading={<>A safer<br /><em>fresh start.</em></>}
      intro="Choose a new password for your Princeton Schools account."
    >
      <PasswordResetConfirmForm />
    </PortalAuthShell>
  );
}
