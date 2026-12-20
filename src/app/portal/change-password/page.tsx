import Link from "next/link";
import { redirect } from "next/navigation";
import { PasswordChangeForm } from "@/components/password-change-form";
import { SchoolWordmark } from "@/components/school-mark";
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
    <main className="portal-login-page">
      <div className="portal-login-page__brand">
        <Link href="/">
          <SchoolWordmark />
        </Link>
      </div>

      <div className="portal-login-card">
        <div className="portal-login-card__crest">
          <span>◈</span>
        </div>

        <p className="eyebrow eyebrow--burgundy">
          <span className="eyebrow__line" />
          Secure your account
        </p>

        <h1>
          One quick
          <br />
          <em>security step.</em>
        </h1>

        <p className="portal-login-card__intro">
          For your protection, choose a new password before entering the
          Princeton Schools workspace.
        </p>

        <PasswordChangeForm redirectTo={redirectTo} />
      </div>

      <p className="portal-login-page__footer">
        Princeton Schools · The Spirit of Achievement
      </p>
    </main>
  );
}
