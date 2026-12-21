import { PortalAuthShell } from "@/components/portal-auth-shell";
import { SuperAdminLoginForm } from "@/components/portal-login-form";

export default function SuperAdminLoginPage() {
  return (
    <PortalAuthShell
      central
      backLabel="← Back to portal selection"
      crest="✦"
      eyebrow="Central administration"
      heading={<>School-wide<br /><em>control room.</em></>}
      intro="This restricted entry is for the single Super Admin provisioned through the secure one-time bootstrap."
      secureNote={{ title: "Protected access", detail: "Campus staff cannot create or grant Super Admin privileges." }}
    >
      <SuperAdminLoginForm />
    </PortalAuthShell>
  );
}
