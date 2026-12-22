import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { PublicPage } from "@/components/public-page";
import { getSiteContent } from "@/lib/site-content";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata("/academics", "Academics", "See how learning is supported at Princeton Schools, from the early years through Primary to College.");

const stages = [
  ["nursery", "Nursery", "Play-based foundations, language, numeracy, care and discovery."],
  ["primary", "Primary", "Strong literacy and numeracy, science, social studies, computing and creative learning."],
  ["college", "College", "Broad secondary preparation, critical thinking, examination readiness and leadership."],
] as const;

export default async function AcademicsPage() {
  const { academicsImages } = await getSiteContent();
  return (
    <PublicPage eyebrow="Learning & Achieving" title={<>Knowledge with<br /><em>character.</em></>} intro="A balanced academic programme supports each stage from early years through College.">
      <div className="public-card-grid public-card-grid--stages">{stages.map(([slug, title, description], index) => (
        <article className="public-info-card public-info-card--stage" key={slug}>
          <div className="public-info-card__photo" role="img" aria-label={`${title} learning`} style={academicsImages[slug] ? { backgroundImage: `linear-gradient(0deg, rgba(16,29,55,.55), transparent 60%), url("${academicsImages[slug]}")` } : undefined}><span className="public-info-card__number">0{index + 1}</span></div>
          <div className="public-info-card__body"><h2>{title}</h2><p>{description}</p><Link href="/admissions" className="text-link">Ask about placement <span aria-hidden="true">↗</span></Link></div>
        </article>
      ))}</div>
      <div className="public-highlight-band"><h2>Make Princeton Your First Choice</h2><p>We take care to nurture the children academically, physically, emotionally and socially. Our experienced staffs are trained to cater to student’s individual needs in order to facilitate their learning process and total development.</p><Link className="button button--gold" href="/portal">Open school portal <span aria-hidden="true">→</span></Link></div>
    </PublicPage>
  );
}
