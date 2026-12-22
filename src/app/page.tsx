import { pageMetadata } from "@/lib/seo";
import { and, asc, desc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { announcements, schoolEvents } from "@/db/schema";
import { SchoolHome } from "@/components/school-home";
import { ensureDefaultCampuses } from "@/lib/default-campuses";
import { getHeroSlides, getSiteContent } from "@/lib/site-content";

export const dynamic = "force-dynamic";

export const metadata = pageMetadata("/", { absolute: "Princeton Schools | Nursery, Primary & College in Surulere" }, "Princeton Schools offers Nursery, Primary and College education in Surulere, Lagos. Learn about our campuses and send an admission enquiry.");

export default async function HomePage() {
  const campuses = await ensureDefaultCampuses();
  const [site, slides] = await Promise.all([getSiteContent(), getHeroSlides()]);
  const [noticeRows, eventRows] = await Promise.all([
    db.select({ id: announcements.id, title: announcements.title, body: announcements.body, imageUrl: announcements.imageUrl, createdAt: announcements.createdAt, campusId: announcements.campusId })
      .from(announcements).where(eq(announcements.published, true)).orderBy(desc(announcements.publishedAt)).limit(3),
    db.select({ id: schoolEvents.id, title: schoolEvents.title, summary: schoolEvents.summary, imageUrl: schoolEvents.imageUrl, startsAt: schoolEvents.startsAt, location: schoolEvents.location, campusId: schoolEvents.campusId })
      .from(schoolEvents).where(and(eq(schoolEvents.published, true), gt(schoolEvents.startsAt, new Date()))).orderBy(asc(schoolEvents.startsAt)).limit(4),
  ]);
  const campusNames = new Map(campuses.map((campus) => [campus.id, campus.name]));

  return (
    <SchoolHome
      content={{ ...site, slides }}
      campuses={campuses.map((campus) => ({ slug: campus.slug, name: campus.name, division: campus.division, description: campus.description, address: campus.address }))}
      notices={noticeRows.map((notice) => ({ ...notice, createdAt: notice.createdAt.toISOString(), campusName: notice.campusId ? campusNames.get(notice.campusId) ?? null : null }))}
      events={eventRows.map((event) => ({ ...event, startsAt: event.startsAt.toISOString(), campusName: event.campusId ? campusNames.get(event.campusId) ?? null : null }))}
    />
  );
}
