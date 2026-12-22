import type { ReactNode } from "react";
import { WorkspaceShell, type WorkspaceNavItem } from "@/components/workspace-shell";

export const STUDENT_NAV: WorkspaceNavItem[] = [
  { key: "portal", href: "/portal/student", icon: "◈", label: "My portal" },
  { key: "reports", href: "/portal/student/report-cards", icon: "▤", label: "Report cards" },
  { key: "classroom", href: "/portal/student/classroom", icon: "✐", label: "E-classroom" },
  { key: "cbt", href: "/cbt-offline.html", icon: "⌑", label: "Offline CBT runner", plainLink: true },
  { key: "campus-portals", href: "/portal", icon: "▧", label: "Campus portals" },
];

export function StudentShell({ campusName, division, pageLabel, pageSubtitle, active = "portal", children }: { active?: string; campusName: string; division: string; pageLabel: string; pageSubtitle?: string; children: ReactNode }) {
  return (
    <WorkspaceShell
      eyebrow={`${division} division`}
      title={campusName}
      navLabel="Student workspace"
      nav={STUDENT_NAV}
      activeKey={active}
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
