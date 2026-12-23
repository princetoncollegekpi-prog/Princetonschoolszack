import type { ReactNode } from "react";
import { and, count, eq } from "drizzle-orm";
import Link from "next/link";
import { ClassicFrame } from "@/components/classic-frame";
import type { WorkspaceNavItem } from "@/components/workspace-shell";
import { getPortalIdentity } from "@/lib/portal-auth";
import { db } from "@/db";
import { admissionEnquiries, staff } from "@/db/schema";

export type CampusSection = "overview" | "my-class" | "students" | "staff" | "classes" | "cbt" | "admissions" | "scores" | "reports" | "classroom" | "attendance" | "parents" | "communication" | "cbt-analysis";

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
    (manager || role === "teacher") && { key: "communication", href: `${base}/communication`, icon: "✉", label: "Communication book" },
    manager && { key: "students", href: `${base}/students`, icon: "♙", label: "Students" },
    manager && { key: "parents", href: `${base}/parents`, icon: "⚭", label: "Parents" },
    manager && { key: "staff", href: `${base}/staff`, icon: "☻", label: "Staff" },
    manager && { key: "classes", href: `${base}/classes`, icon: "▦", label: "Classes & subjects" },
    (manager || role === "teacher") && { key: "cbt", href: `${base}/cbt`, icon: "⌑", label: "Question bank & CBT" },
    (manager || role === "teacher") && { key: "cbt-analysis", href: `${base}/cbt-analysis`, icon: "▥", label: "Analyse CBT" },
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
  const me = await getPortalIdentity({ campusSlug: slug });
  const [mine] = me ? await db.select({ photo: staff.photographUrl }).from(staff).where(and(eq(staff.profileId, me.profile.id), eq(staff.campusId, campus.id))).limit(1) : [];
  const nav = campusNav(slug, role, newAdmissions);
  const groups: [string, string, string[]][] = [
    ["Students", "#f0a020", ["my-class", "students", "parents", "attendance"]], ["Classes", "#d33", ["classes"]], ["Assessments", "#2aa7e0", ["scores"]],
    ["Report Card", "#f0a020", ["reports"]], ["School", "#d33", ["staff", "admissions"]], ["CBT & Question Bank", "#1cc", ["cbt", "cbt-analysis"]],
    ["E-Classroom", "#1cc", ["classroom", "communication"]],
  ];
  const menu = <>
    <Link href={`/portal/${slug}/dashboard`}>Dashboard</Link>
    {groups.map(([label, colour, keys]) => {
      const items = nav.filter((n) => keys.includes(n.key));
      return items.length > 0 && (
        <details key={label} open={keys.includes(active)}>
          <summary><i style={{ color: colour }}>●</i> {label}</summary>
          {items.map((n) => <Link key={n.key} href={n.href} aria-current={n.key === active ? "page" : undefined}>{n.label}{n.badge ? ` (${n.badge})` : ""}</Link>)}
        </details>
      );
    })}
  </>;
  return (
    <ClassicFrame kind="staff" photo={mine?.photo} name={me?.profile.fullName ?? ""} menu={menu}>
      <header className="classic__top">{campus.name} / {pageLabel}{topbarAction && <a href={topbarAction.href}>{topbarAction.label}</a>}</header>
      {children}
    </ClassicFrame>
  );
}
