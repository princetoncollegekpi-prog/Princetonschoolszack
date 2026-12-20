
import Link from "next/link";
import { redirect } from "next/navigation";
import { PasswordChangeForm } from "@/components/password-change-form";
import { SchoolWordmark } from "@/components/school-mark";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

export default async function ChangePasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; central?: string }>;
}) {
  const query = await searchParams;

  const campus =
    query.campus && /^[a-z0-9-]{2,80}$/.test(query.campus)
      ? query.campus
      : undefined;

  const centralRequested = query.central === "1";

  const identity = await getPortalIdentity(
    centralRequested
      ? {}
      : campus
        ? { campusSlug: campus }
        : {}
  );

  if (!identity) {
    redirect(
      centralRequested
        ? "/portal/super-admin/login"
        : campus
          ? `/portal/${campus}/login`
          : "/portal/super-admin/login"
    );
  }

  const central = identity.profile.systemRole === "super_admin";

  if (centralRequested && !central) {
    redirect(campus ? `/portal/${campus}/login` : "/portal");
  }

  const redirectTo = central
    ? "/portal/super-admin/dashboard"
    : campus
      ? `/portal/${campus}/dashboard`
      : "/portal";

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
