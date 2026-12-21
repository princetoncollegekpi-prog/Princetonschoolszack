import { notFound, redirect } from "next/navigation";
import { PortalLoginForm } from "@/components/portal-login-form";
import { PortalAuthShell } from "@/components/portal-auth-shell";
import { ensureDefaultCampuses, getCampusBySlug } from "@/lib/default-campuses";
import { SUPER_ADMIN_LOGIN_PATH } from "@/lib/portal-routes";

export const dynamic = "force-dynamic";

export default async function CampusLoginPage({ params, searchParams }: { params: Promise<{ campus: string }>; searchParams: Promise<{ role?: string }> }) {
  const [{ campus: slug }, query] = await Promise.all([params, searchParams]);
  // "central" is the internal label for school-wide administration, not a campus: send stale links to the real Super Admin sign-in.
  if (slug === "central") redirect(SUPER_ADMIN_LOGIN_PATH);
  await ensureDefaultCampuses();
  const campus = await getCampusBySlug(slug);
  if (!campus?.active) notFound();

  return (
    <PortalAuthShell
      backLabel="← Choose another campus"
      crest={campus.division === "nursery" ? "✿" : campus.division === "primary" ? "✳" : "⌑"}
      eyebrow={campus.name}
      heading={<>Good to have<br /><em>you back.</em></>}
      intro="Sign in with the account and campus role assigned to you by Princeton Schools."
      secureNote={{ title: "Secure school access", detail: "Your campus assignment is checked before access is granted." }}
    >
      <PortalLoginForm campus={campus.slug} initialRole={query.role} />
    </PortalAuthShell>
  );
}
