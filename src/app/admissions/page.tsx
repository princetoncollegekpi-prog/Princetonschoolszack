import { pageMetadata } from "@/lib/seo";
import { AdmissionsForm } from "@/components/admissions-form";
import { SiteHeader } from "@/components/site-header";
import { ensureDefaultCampuses } from "@/lib/default-campuses";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata("/admissions", "Admissions", "Send an admission enquiry to the Nursery, Primary or College division of Princeton Schools in Surulere, Lagos.");

export default async function AdmissionsPage() {
  const campuses = await ensureDefaultCampuses();
  return (
    <main>
      <SiteHeader variant="page" />
      <section className="section admissions-section admissions-route-section">
        <div className="page-width admissions-grid">
          <div className="admissions-intro">
            <p className="eyebrow eyebrow--gold"><span className="eyebrow__line" />Your next chapter</p>
            <h1>Let’s find the<br /><em>right beginning.</em></h1>
            <p>Tell us about your family and the campus you are considering. Your enquiry is routed only to that campus admissions team.</p>
            <div className="admissions-aside"><span className="admissions-aside__number">↗</span><p><strong>A personal response.</strong><br />Every enquiry receives a unique reference so the campus can follow up.</p></div>
          </div>
          <AdmissionsForm campuses={campuses.map((campus) => ({ slug: campus.slug, name: campus.name }))} />
        </div>
      </section>
    </main>
  );
}
