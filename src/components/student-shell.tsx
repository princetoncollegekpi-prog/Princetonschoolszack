import Link from "next/link";
import type { ReactNode } from "react";
import { and, eq } from "drizzle-orm";
import { ClassicFrame } from "@/components/classic-frame";
import type { WorkspaceNavItem } from "@/components/workspace-shell";
import { db } from "@/db";
import { classArms, schoolClasses } from "@/db/schema";
import { getStudentSession } from "@/lib/student-auth";

export const STUDENT_NAV: WorkspaceNavItem[] = [
  { key: "portal", href: "/portal/student", icon: "", label: "Home" },
  { key: "news", href: "/news", icon: "", label: "Announcements" },
  { key: "reports", href: "/portal/student/report-cards", icon: "", label: "Report Card" },
  { key: "classroom", href: "/portal/student/classroom", icon: "", label: "Previous Lessons" },
  { key: "profile", href: "/portal/student/profile", icon: "", label: "My Profile" },
];

export async function StudentShell({ pageLabel, active = "portal", children }: { active?: string; campusName: string; division: string; pageLabel: string; pageSubtitle?: string; children: ReactNode }) {
  const s = (await getStudentSession())?.student;
  const [arm] = s?.classArmId ? await db.select({ c: schoolClasses.name, a: classArms.name }).from(classArms).innerJoin(schoolClasses, eq(classArms.classId, schoolClasses.id)).where(and(eq(classArms.id, s.classArmId))) : [];
  const menu = <><small>MY DESK</small>{STUDENT_NAV.map((n) => <Link key={n.key} href={n.href} aria-current={n.key === active ? "page" : undefined}>{n.label}</Link>)}</>;
  return (
    <ClassicFrame kind="student" photo={s?.photographUrl} name={s ? [s.firstName, s.middleName, s.lastName].filter(Boolean).join(" ") : pageLabel} caption={arm ? `Current Class : ${arm.c} ${arm.a}` : undefined} menu={menu}>
      {children}
    </ClassicFrame>
  );
}
