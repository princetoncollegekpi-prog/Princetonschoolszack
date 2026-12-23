import type { ReactNode } from "react";
import { and, count, eq } from "drizzle-orm";
import { WorkspaceShell, type WorkspaceNavItem } from "@/components/workspace-shell";
import { db } from "@/db";
import { admissionEnquiries } from "@/db/schema";

export type CampusSection = "overview" | "my-class" | "students" | "staff" | "classes" | "cbt" | "admissions" | "scores" | "reports" | "classroom" | "attendance" | "parents";

type CampusLike = { id: string; name: string; division: string };

export function isCampusManager(role: string) {
  return role === "super_admin" || role === "head_of_campus" || role === "campus_admin";
}

/**
 * Fixed campus navigation. The links a person sees depend ONLY on their role,
 * never on which page they happen to be on, so the sidebar never changes while browsing.
 */
export function campusNav(slug: string, role: string, newAdmissions = 0): WorkspaceNavItem[] {
  const base = `/portal/${slug}/dashboard`;
  const manager = isCampusManager(role);
  const items: (WorkspaceNavItem | false)[] = [
    { key: "overview", href: base, icon: "◈", label: "Overview" },
    (manager || role === "teacher") && { key: "my-class", href: `${base}/my-class`, icon: "♧", label: "My class & slips" },
    (manager || role === "teacher") && { key: "attendance", href: `${base}/attendance`, icon: "✓", label: "Attendance" },
    (manager || role === "teacher") && { key: "scores", href: `${base}/scores`, icon: "✎", label: "Score entry" },
    (manager || role === "teacher") && { key: "reports", href: `${base}/reports`, icon: "▤", label: "Report cards" },
    (manager || role === "teacher") && { key: "classroom", href: `${base}/classroom`, icon: "✐", label: "E-classroom" },
    manager && { key: "students", href: `${base}/students`, icon: "♙", label: "Students" },
    manager && { key: "parents", href: `${base}/parents`, icon: "⚭", label: "Parents" },
    manager && { key: "staff", href: `${base}/staff`, icon: "☻", label: "Staff" },
    manager && { key: "classes", href: `${base}/classes`, icon: "▦", label: "Classes & subjects" },
    (manager || role === "teacher") && { key: "cbt", href: `${base}/cbt`, icon: "⌑", label: "Question bank & CBT" },
    manager && { key: "admissions", href: `${base}/admissions`, icon: "✉", label: "Admissions", badge: newAdmissions },
  ];
  return items.filter((item): item is WorkspaceNavItem => Boolean(item));
}

export async function CampusShell({ slug, campus, role, active, pageLabel, pageSubtitle, topbarAction, children }: {
  slug: string;
  campus: CampusLike;
  role: string;
  active: CampusSection;
  pageLabel: string;
  pageSubtitle?: string;
  topbarAction?: { href: string; label: string };
  children: ReactNode;
}) {
  const newAdmissions = isCampusManager(role)
    ? ((await db.select({ value: count() }).from(admissionEnquiries).where(and(eq(admissionEnquiries.campusId, campus.id), eq(admissionEnquiries.status, "new"))))[0]?.value ?? 0)
    : 0;
  return (
    <WorkspaceShell
      eyebrow={`${campus.division} division`}
      title={campus.name}
      navLabel="Campus workspace"
      nav={campusNav(slug, role, newAdmissions)}
      activeKey={active}
      footerNote="Access is limited to your assigned campus and role."
      rootLabel={campus.name}
      rootHref={`/portal/${slug}/dashboard`}
      pageLabel={pageLabel}
      pageSubtitle={pageSubtitle}
      topbarAction={topbarAction}
    >
      {children}
    </WorkspaceShell>
  );
}
