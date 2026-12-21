import type { ReactNode } from "react";
import { WorkspaceShell, type WorkspaceNavItem } from "@/components/workspace-shell";

export const STUDENT_NAV: WorkspaceNavItem[] = [
  { key: "portal", href: "/portal/student", icon: "◈", label: "My portal" },
  { key: "cbt", href: "/cbt-offline.html", icon: "⌑", label: "Offline CBT runner", plainLink: true },
  { key: "campus-portals", href: "/portal", icon: "▧", label: "Campus portals" },
];

export function StudentShell({ campusName, division, pageLabel, pageSubtitle, children }: { campusName: string; division: string; pageLabel: string; pageSubtitle?: string; children: ReactNode }) {
  return (
    <WorkspaceShell
      eyebrow={`${division} division`}
      title={campusName}
      navLabel="Student workspace"
      nav={STUDENT_NAV}
      activeKey="portal"
      footerNote="Your school username and password are the same details used for the LAN CBT."
      rootLabel="Student portal"
      rootHref="/portal/student"
      pageLabel={pageLabel}
      pageSubtitle={pageSubtitle}
      publicLabel="View school website"
    >
      {children}
    </WorkspaceShell>
  );
}
