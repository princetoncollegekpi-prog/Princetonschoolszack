import { SchoolCrest } from "@/components/school-crest";
import { getSiteContent } from "@/lib/site-content";

export { SchoolCrest, SchoolMark } from "@/components/school-crest";

export async function SchoolWordmark({ compact = false }: { compact?: boolean }) {
  const { logoUrl } = await getSiteContent();
  return (
    <span className="school-wordmark">
      <SchoolCrest logoUrl={logoUrl} className={compact ? "school-wordmark__crest school-wordmark__crest--small" : "school-wordmark__crest"} />
      <span className="school-wordmark__copy">
        <span className="school-wordmark__name">Princeton</span>
        <span className="school-wordmark__tag">SCHOOLS <span>· EST. 1983</span></span>
      </span>
    </span>
  );
}
