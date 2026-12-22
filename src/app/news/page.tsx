import { pageMetadata } from "@/lib/seo";
import { and, asc, desc, eq, gt } from "drizzle-orm";
import { PublicPage } from "@/components/public-page";
import { db } from "@/db";
import { announcements, schoolEvents } from "@/db/schema";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata("/news", "News & Events", "School announcements and upcoming dates from Princeton Schools Nursery, Primary and College.");

export default async function NewsPage() {
  const [notices, events] = await Promise.all([
    db.select({ id: announcements.id, title: announcements.title, body: announcements.body, imageUrl: announcements.imageUrl, createdAt: announcements.createdAt }).from(announcements).where(eq(announcements.published, true)).orderBy(desc(announcements.publishedAt)).limit(50),
    db.select({ id: schoolEvents.id, title: schoolEvents.title, summary: schoolEvents.summary, imageUrl: schoolEvents.imageUrl, startsAt: schoolEvents.startsAt, location: schoolEvents.location }).from(schoolEvents).where(and(eq(schoolEvents.published, true), gt(schoolEvents.startsAt, new Date()))).orderBy(asc(schoolEvents.startsAt)).limit(50),
  ]);
  return (
    <PublicPage eyebrow="Princeton Today" title={<>News &<br /><em>events.</em></>} intro="Published school announcements and upcoming campus dates appear here.">
      <div className="news-page-grid">
        <section className="public-prose-card"><h2>Latest announcements</h2>{notices.length ? <div className="news-page-list">{notices.map((notice) => <article key={notice.id}>{notice.imageUrl && <div className="news-page-image" role="img" aria-label={notice.title} style={{ backgroundImage: `url("${notice.imageUrl}")` }} />}<time dateTime={notice.createdAt.toISOString()}>{notice.createdAt.toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" })}</time><h3>{notice.title}</h3><p>{notice.body}</p></article>)}</div> : <div className="workspace-empty"><span>✳</span><h3>No announcements published yet.</h3><p>When the school publishes news, it will open on this page instead of scrolling the homepage.</p></div>}</section>
        <section className="public-prose-card"><h2>Upcoming events</h2>{events.length ? <div className="news-page-list">{events.map((event) => <article key={event.id}>{event.imageUrl && <div className="news-page-image" role="img" aria-label={event.title} style={{ backgroundImage: `url("${event.imageUrl}")` }} />}<time dateTime={event.startsAt.toISOString()}>{event.startsAt.toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "long", year: "numeric" })}</time><h3>{event.title}</h3><p>{event.summary}{event.location ? ` · ${event.location}` : ""}</p></article>)}</div> : <div className="workspace-empty"><span>◷</span><h3>No upcoming events yet.</h3><p>Published calendar dates will be listed here.</p></div>}</section>
      </div>
    </PublicPage>
  );
}
