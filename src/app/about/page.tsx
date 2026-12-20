import Link from "next/link";
import { PublicPage } from "@/components/public-page";

export const metadata = { title: "About Us" };

export default function AboutPage() {
  return (
    <PublicPage eyebrow="About Princeton" title={<>Good beginnings.<br /><em>Great possibilities.</em></>} intro="For more than four decades, Princeton Schools has nurtured confident learners, strong character and a lasting spirit of achievement.">
      <div className="public-content-grid">
        <article className="public-prose-card"><h2>Our story</h2><p>Princeton Schools serves families in Surulere, Lagos through Nursery, Primary and College divisions. Our approach combines strong academic foundations with care, discipline, creativity and personal encouragement.</p><p>We believe education is more than examinations. It is the steady work of helping each child find their voice, understand their responsibility to others and develop the confidence to pursue meaningful goals.</p></article>
        <article className="public-prose-card"><h2>Our philosophy</h2><ul className="public-check-list"><li><strong>Curiosity</strong><span>We encourage questions, exploration and purposeful learning.</span></li><li><strong>Character</strong><span>We practise kindness, responsibility, respect and resilience.</span></li><li><strong>Achievement</strong><span>We recognise effort and celebrate steady, measurable progress.</span></li><li><strong>Partnership</strong><span>Parents, teachers and students work together as one school community.</span></li></ul><Link className="button button--burgundy" href="/admissions">Join our school community <span aria-hidden="true">→</span></Link></article>
      </div>
    </PublicPage>
  );
}
