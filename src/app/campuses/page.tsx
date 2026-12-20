import Link from "next/link";
import { PublicPage } from "@/components/public-page";
import { ensureDefaultCampuses } from "@/lib/default-campuses";

export const dynamic = "force-dynamic";
export const metadata = { title: "Our Campuses" };

const images: Record<string, string> = {
  nursery: "https://images.pexels.com/photos/5905488/pexels-photo-5905488.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=760&w=1000",
  primary: "https://images.pexels.com/photos/8617839/pexels-photo-8617839.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=760&w=1000",
  college: "https://images.pexels.com/photos/5905554/pexels-photo-5905554.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=760&w=1000",
};

export default async function CampusesPage() {
  const campuses = await ensureDefaultCampuses();
  return (
    <PublicPage eyebrow="Our School Divisions" title={<>One school.<br /><em>Three journeys.</em></>} intro="Choose a division to begin an admission enquiry or sign in to its campus portal.">
      <div className="campus-grid campus-grid--page">{campuses.map((campus, index) => (
        <article className="campus-card" key={campus.id}>
          <div className="campus-card__photo" role="img" aria-label={`${campus.name} illustrative school image`} style={{ backgroundImage: `linear-gradient(0deg, rgba(16,29,55,.72), transparent 75%), url("${images[campus.slug] ?? images.college}")` }}><span className="campus-card__number">0{index + 1}</span><span className="campus-card__division">{campus.division}</span></div>
          <div className="campus-card__body"><h3>{campus.name}</h3><p>{campus.description}</p><div className="campus-card__links"><Link href="/admissions" className="text-link">Admissions <span aria-hidden="true">↗</span></Link><Link href={`/portal/${campus.slug}/login`} className="campus-card__portal">Portal login <span aria-hidden="true">→</span></Link></div></div>
        </article>
      ))}</div>
    </PublicPage>
  );
}
