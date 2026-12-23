import { describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/components/school-mark", () => ({ SchoolWordmark: () => <span>Princeton</span> }));

import { campusNav } from "./campus-shell";
import { SUPER_ADMIN_NAV, SuperAdminShell, type SuperAdminSection } from "./super-admin-shell";
import { STUDENT_NAV } from "./student-shell";

const links = (html: string) => [...html.matchAll(/workspace-nav-link[^>]*href="([^"]+)"/g)].map((m) => m[1]);

describe("sidebar consistency", () => {
  it("shows the exact same Super Admin links on every central page", () => {
    const sections: SuperAdminSection[] = ["overview", "campuses", "website", "lan-sync"];
    const rendered = sections.map((active) => links(renderToStaticMarkup(<SuperAdminShell active={active} pageLabel="x"><div /></SuperAdminShell>)));
    for (const list of rendered) expect(list).toEqual(SUPER_ADMIN_NAV.map((item) => item.href));
  });

  it("gives every campus manager the same full list, independent of the page", () => {
    for (const role of ["head_of_campus", "campus_admin", "super_admin"]) {
      expect(campusNav("college", role).map((i) => i.key)).toEqual(["overview", "my-class", "attendance", "scores", "reports", "classroom", "communication", "students", "parents", "staff", "classes", "cbt", "cbt-analysis", "admissions"]);
    }
  });

  it("limits teachers to their own tools and hides admin pages", () => {
    expect(campusNav("college", "teacher").map((i) => i.key)).toEqual(["overview", "my-class", "attendance", "scores", "reports", "classroom", "communication", "cbt", "cbt-analysis"]);
    expect(campusNav("college", "parent").map((i) => i.key)).toEqual(["overview"]);
  });

  it("student navigation is fixed", () => {
    expect(STUDENT_NAV.map((i) => i.label)).toEqual(["Home", "Announcements", "Report Card", "Previous Lessons", "My Profile"]);
  });

  it("no portal page draws its own sidebar any more", () => {
    const root = join(process.cwd(), "src/app/portal");
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/page\.tsx$/.test(name) && readFileSync(full, "utf8").includes("workspace-sidebar")) offenders.push(full);
      }
    };
    walk(root);
    expect(offenders).toEqual([]);
  });
});
