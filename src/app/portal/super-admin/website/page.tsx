import Link from "next/link";
import { asc, desc, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/logout-button";
import { SchoolWordmark } from "@/components/school-mark";
import { WebsiteManager } from "@/components/website-manager";
import { db } from "@/db";
import { announcements, campuses, schoolEvents, websiteContent, websiteSlides } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";
import { CONTENT_KEYS, defaultCampusImages, defaultOverview, defaultPhotos, normalizeContent, type Overview, type PagePhotos } from "@/lib/site-content";

export const dynamic = "force-dynamic";

export default async function SuperAdminWebsitePage() {
  const identity = await getPortalIdentity({ expectedRole: "super_admin" });
  if (!identity) redirect("/portal/super-admin/login");
  if (identity.profile.forcePasswordChange) redirect("/portal/change-password?central=1");

  const [contentRows, slides, notices, events, campusRows] = await Promise.all([
    db.select({ key: websiteContent.key, value: websiteContent.value }).from(websiteContent).where(inArray(websiteContent.key, [...CONTENT_KEYS])),
    db.select().from(websiteSlides).orderBy(asc(websiteSlides.sortOrder), asc(websiteSlides.createdAt)),
    db.select().from(announcements).orderBy(desc(announcements.createdAt)).limit(100),
    db.select().from(schoolEvents).orderBy(desc(schoolEvents.startsAt)).limit(100),
    db.select({ id: campuses.id, slug: campuses.slug, name: campuses.name }).from(campuses).orderBy(asc(campuses.name)),
  ]);
  const stored = (key: (typeof CONTENT_KEYS)[number]) => normalizeContent(key, contentRows.find((row) => row.key === key)?.value);

  return (
    <main className="workspace-page">
      <aside className="workspace-sidebar"><Link className="workspace-sidebar__brand" href="/"><SchoolWordmark compact /></Link><div className="workspace-sidebar__campus"><span>Central school office</span><strong>Super Admin</strong></div><nav aria-label="Central workspace"><Link className="workspace-nav-link" href="/portal/super-admin/dashboard"><span>◈</span> Overview</Link><Link className="workspace-nav-link" href="/portal/super-admin/campuses"><span>▦</span> Campuses</Link><Link className="workspace-nav-link workspace-nav-link--active" href="/portal/super-admin/website"><span>✎</span> Website content</Link><Link className="workspace-nav-link" href="/portal/super-admin/lan-sync"><span>⇄</span> LAN CBT sync</Link></nav><div className="workspace-sidebar__bottom"><p>Changes go live on the public website as soon as you save.</p><LogoutButton /></div></aside>
      <section className="workspace-main"><header className="workspace-topbar"><div><span className="workspace-topbar__crumb"><Link href="/portal/super-admin/dashboard">Central administration</Link> <span> / </span> Website content</span><p>Public website editor</p></div><Link href="/" className="workspace-topbar__public" target="_blank">View public website ↗</Link></header>
        <div className="workspace-content">
          <div className="workspace-page-heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Central administration</p><h1>Website content.</h1><p>Edit the school logo, overview text, landing page images, news and events without touching any code.</p></div></div>
          <WebsiteManager
            logoUrl={String(stored("site.logo").url ?? "")}
            overview={{ ...defaultOverview, ...(stored("site.overview") as Overview) }}
            photos={{ ...defaultPhotos, ...(stored("site.photos") as PagePhotos) }}
            campusImages={{ ...defaultCampusImages, ...(stored("site.campusImages") as Record<string, string>) }}
            academicsImages={{ ...defaultCampusImages, ...(stored("site.campusImages") as Record<string, string>), ...(stored("site.academicsImages") as Record<string, string>) }}
            slides={slides.map((slide) => ({ id: slide.id, imageUrl: slide.imageUrl, altText: slide.altText, eyebrow: slide.eyebrow, headline: slide.headline, caption: slide.caption, sortOrder: slide.sortOrder, active: slide.active }))}
            announcements={notices.map((notice) => ({ id: notice.id, campusId: notice.campusId, title: notice.title, body: notice.body, imageUrl: notice.imageUrl, published: notice.published, createdAt: notice.createdAt.toISOString() }))}
            events={events.map((event) => ({ id: event.id, campusId: event.campusId, title: event.title, summary: event.summary, imageUrl: event.imageUrl, startsAt: event.startsAt.toISOString(), location: event.location, published: event.published }))}
            campuses={campusRows}
          />
        </div>
      </section>
    </main>
  );
}
