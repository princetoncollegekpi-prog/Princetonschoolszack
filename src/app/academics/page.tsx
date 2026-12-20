import Link from "next/link";
import { PublicPage } from "@/components/public-page";

export const metadata = { title: "Academics" };
const stages = [
  ["Nursery", "Play-based foundations, language, numeracy, care and discovery."],
  ["Primary", "Strong literacy and numeracy, science, social studies, computing and creative learning."],
  ["College", "Broad secondary preparation, critical thinking, examination readiness and leadership."],
];
export default function AcademicsPage() {
  return (
    <PublicPage eyebrow="Learning & Achieving" title={<>Knowledge with<br /><em>character.</em></>} intro="A balanced academic programme supports each stage from early years through College.">
      <div className="public-card-grid">{stages.map(([title, description], index) => <article className="public-info-card" key={title}><span className="public-info-card__number">0{index + 1}</span><h2>{title}</h2><p>{description}</p><Link href="/admissions" className="text-link">Ask about placement <span aria-hidden="true">↗</span></Link></article>)}</div>
      <div className="public-highlight-band"><h2>Assessment and CBT</h2><p>Teachers can build question banks, import bulk question batches, assign unique exam codes and publish examinations. The LAN CBT host supports offline school-network examinations with immediate objective scoring and signed result synchronization.</p><Link className="button button--gold" href="/portal">Open school portal <span aria-hidden="true">→</span></Link></div>
    </PublicPage>
  );
}
