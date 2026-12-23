import Link from "next/link";
import type { ReactNode } from "react";
import { MyPhoto } from "@/components/my-photo";
import { LogoutButton } from "@/components/logout-button";
import { SchoolWordmark } from "@/components/school-mark";

/**
 * The ONE layout used by every signed-in workspace (Super Admin, campus staff, student).
 *
 * Pages never draw their own sidebar or top bar. They pass the active item key and a
 * page title to a workspace shell (SuperAdminShell / CampusShell / StudentShell), which
 * builds a fixed navigation list for that kind of user. That is what keeps the left-hand
 * links identical on every page of the same workspace.
 */
export type WorkspaceNavItem = {
  key: string;
  href: string;
  icon: string;
  label: string;
  badge?: number;
  /** Open in the same tab but skip client routing (files, downloads). */
  plainLink?: boolean;
};

export type WorkspaceShellProps = {
  /** Small gold line above the workspace name, e.g. "Central school office". */
  eyebrow: string;
  /** Workspace name, e.g. "Super Admin" or the campus name. */
  title: string;
  navLabel: string;
  nav: WorkspaceNavItem[];
  activeKey: string;
  footerNote: string;
  /** First breadcrumb (links to `rootHref` unless this page IS the root). */
  rootLabel: string;
  rootHref: string;
  /** Current page name in the breadcrumb. */
  pageLabel: string;
  /** Small caption under the breadcrumb. */
  pageSubtitle?: string;
  publicLabel?: string;
  /** Optional extra action shown just before the "View public website" link. */
  topbarAction?: { href: string; label: string };
  children: ReactNode;
};

export function WorkspaceShell({
  eyebrow, title, navLabel, nav, activeKey, footerNote,
  rootLabel, rootHref, pageLabel, pageSubtitle, publicLabel = "View public website", topbarAction, children,
}: WorkspaceShellProps) {
  const isRootPage = activeKey === nav[0]?.key;
  return (
    <main className="workspace-page">
      <aside className="workspace-sidebar">
        <Link className="workspace-sidebar__brand" href="/"><SchoolWordmark compact /></Link>
        <div className="workspace-sidebar__campus"><span>{eyebrow}</span><strong>{title}</strong></div>
        <nav aria-label={navLabel}>
          {nav.map((item) => {
            const className = `workspace-nav-link${item.key === activeKey ? " workspace-nav-link--active" : ""}`;
            const content = <><span aria-hidden="true">{item.icon}</span> {item.label}{item.badge ? <b>{item.badge}</b> : null}</>;
            return item.plainLink
              ? <a key={item.key} className={className} href={item.href}>{content}</a>
              : <Link key={item.key} className={className} href={item.href} aria-current={item.key === activeKey ? "page" : undefined}>{content}</Link>;
          })}
        </nav>
        <div className="workspace-sidebar__bottom"><p>{footerNote}</p><LogoutButton /></div>
      </aside>
      <section className="workspace-main">
        <header className="workspace-topbar">
          <div>
            <span className="workspace-topbar__crumb">
              {isRootPage ? rootLabel : <Link href={rootHref}>{rootLabel}</Link>} <span> / </span> {pageLabel}
            </span>
            {pageSubtitle && <p>{pageSubtitle}</p>}
          </div>
          <div className="workspace-topbar__actions">
            <MyPhoto />
            {topbarAction && <a href={topbarAction.href} className="workspace-topbar__public">{topbarAction.label}</a>}
            <Link href="/" className="workspace-topbar__public">{publicLabel} ↗</Link>
          </div>
        </header>
        {children}
      </section>
    </main>
  );
}
