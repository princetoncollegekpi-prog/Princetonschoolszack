import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { PublicPage } from "@/components/public-page";
import { getSiteContent } from "@/lib/site-content";

export const metadata = pageMetadata("/about", "About Us", "The story and values of Princeton Schools, a school community in Surulere, Lagos, nurturing the spirit of achievement since 1983.");

export const dynamic = "force-dynamic";

export default async function AboutPage() {
  const { overview } = await getSiteContent();
  return (
    <PublicPage eyebrow="About Princeton" title={<>{overview.headingMain}<br /><em>{overview.headingAccent}</em></>} intro={overview.lead}>
      <div className="public-content-grid">
        <article className="public-prose-card">{overview.imageUrl && <div className="public-prose-card__photo" role="img" aria-label="Princeton Schools" style={{ backgroundImage: `url("${overview.imageUrl}")` }} />}<h2>Our story</h2><p>{overview.lead}</p><p>{overview.body}</p></article>
        <article className="public-prose-card"><h2>Our philosophy</h2><ul className="public-check-list"><li><strong>Curiosity</strong><span>We encourage questions, exploration and purposeful learning.</span></li><li><strong>Character</strong><span>We practise kindness, responsibility, respect and resilience.</span></li><li><strong>Achievement</strong><span>We recognise effort and celebrate steady, measurable progress.</span></li><li><strong>Partnership</strong><span>Parents, teachers and students work together as one school community.</span></li></ul><Link className="button button--burgundy" href="/admissions">Join our school community <span aria-hidden="true">→</span></Link></article>
      </div>
    </PublicPage>
  );
}
