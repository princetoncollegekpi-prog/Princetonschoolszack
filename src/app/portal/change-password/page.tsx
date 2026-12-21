import { redirect } from "next/navigation";
import { PasswordChangeForm } from "@/components/password-change-form";
import { PortalAuthShell } from "@/components/portal-auth-shell";
import { getPortalIdentity } from "@/lib/portal-auth";
import { decideChangePasswordRoute, parseCampusSlug } from "@/lib/portal-routes";

export const dynamic = "force-dynamic";

export default async function ChangePasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; central?: string }>;
}) {
  const query = await searchParams;

  // "central" (and other reserved words) can never be treated as a campus slug.
  const campus = parseCampusSlug(query.campus);
  const centralRequested = query.central === "1";

  // Privileges come from the authenticated identity only; the query string just says where to go next.
  const superAdminIdentity = await getPortalIdentity({ expectedRole: "super_admin" });
  const campusIdentity =
    !superAdminIdentity && !centralRequested && campus ? await getPortalIdentity({ campusSlug: campus }) : null;

  const decision = decideChangePasswordRoute({
    centralRequested,
    campus,
    isSuperAdmin: Boolean(superAdminIdentity),
    hasCampusAccess: Boolean(campusIdentity),
  });
  if (decision.action === "redirect") redirect(decision.to);
  const redirectTo = decision.redirectTo;

  return (
    <PortalAuthShell
      backHref={campus ? `/portal/${campus}/login` : superAdminIdentity ? "/portal/super-admin/login" : "/portal"}
      backLabel="← Back to sign in"
      crest="◈"
      eyebrow="Secure your account"
      heading={<>One quick<br /><em>security step.</em></>}
      intro="For your protection, choose a new password before entering the Princeton Schools workspace."
    >
      <PasswordChangeForm redirectTo={redirectTo} />
    </PortalAuthShell>
  );
}
