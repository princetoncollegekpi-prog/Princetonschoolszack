import type { ReactNode } from "react";
import { WorkspaceShell, type WorkspaceNavItem } from "@/components/workspace-shell";

/** Fixed Super Admin navigation. Add a link here once and it appears on every central page. */
export const SUPER_ADMIN_NAV: WorkspaceNavItem[] = [
  { key: "overview", href: "/portal/super-admin/dashboard", icon: "◈", label: "Overview" },
  { key: "campuses", href: "/portal/super-admin/campuses", icon: "▦", label: "Manage campuses" },
  { key: "website", href: "/portal/super-admin/website", icon: "✎", label: "Website content" },
  { key: "lan-sync", href: "/portal/super-admin/lan-sync", icon: "⇄", label: "LAN CBT sync" },
  { key: "campus-sign-in", href: "/portal", icon: "▧", label: "Campus sign-in" },
];

export type SuperAdminSection = "overview" | "campuses" | "website" | "lan-sync";

export function SuperAdminShell({ active, pageLabel, pageSubtitle, children }: { active: SuperAdminSection; pageLabel: string; pageSubtitle?: string; children: ReactNode }) {
  return (
    <WorkspaceShell
      eyebrow="Central school office"
      title="Super Admin"
      navLabel="Central workspace"
      nav={SUPER_ADMIN_NAV}
      activeKey={active}
      footerNote="Central oversight · all assigned school divisions."
      rootLabel="Central administration"
      rootHref="/portal/super-admin/dashboard"
      pageLabel={pageLabel}
      pageSubtitle={pageSubtitle}
    >
      {children}
    </WorkspaceShell>
  );
}
