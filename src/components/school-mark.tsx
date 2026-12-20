import type { SVGProps } from "react";
import { getSiteContent } from "@/lib/site-content";

export function SchoolMark({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 88 96" fill="none" {...props}>
      <path d="M43.9 5.5c18 0 32.6 14.6 32.6 32.6 0 15.3-7.6 26.4-18.8 36.4L43.9 88 30.2 74.5C19 64.5 11.3 53.4 11.3 38.1c0-18 14.6-32.6 32.6-32.6Z" fill="#0D3D91" stroke="#E4B94D" strokeWidth="2" />
      <path d="m43.9 14.2 2.3 5 5.5.7-4 3.8 1 5.5-4.8-2.7-4.8 2.7 1-5.5-4-3.8 5.5-.7 2.3-5Z" fill="#F4CB62" />
      <circle cx="26.8" cy="32.2" r="2.2" fill="#F4CB62" />
      <circle cx="61.1" cy="32.2" r="2.2" fill="#F4CB62" />
      <circle cx="32.1" cy="19.8" r="1.8" fill="#F4CB62" />
      <circle cx="55.8" cy="19.8" r="1.8" fill="#F4CB62" />
      <path d="M17 49.5c8.3 8.3 14.5 11.7 22 13.3 1.1-4.5 3.2-8 6.6-10.6 4.2-3.1 9.1-4.7 15.2-5 3.5-.2 6.7.4 9.8 1.5-1.7 8.2-7.8 16.2-16.6 23.5L44 81.7l-9.3-9.1C26.3 64.5 20 57.5 17 49.5Z" fill="#F8F5E7" />
      <path d="M44 73.4c.1-8.6 2.4-15.3 7.5-20.1 4.1-3.9 9.5-5.3 15.5-4.6M43.7 72.9c-1.1-5.1-3.9-9.1-8.2-12.1-3.7-2.7-7.5-3.9-12.1-4" stroke="#0D3D91" strokeWidth="3" strokeLinecap="round" />
      <path d="M43.8 70.8c-1.4-7.8-1-12.7 1.4-15.2 1.2-1.2 2.5-1.4 3.7-.7.9.6 1.4 1.6 1.5 2.9l.1 5.6 4.1-3.7c1.4-1.2 3.1-.9 4 .1.9 1 .8 2.6-.4 3.8l-6.2 6.7" stroke="#0D3D91" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M25 57.4c6.6 8.5 12.7 13.7 19 18.6 7.6-6 14.7-12.2 19.5-19.4" stroke="#E4B94D" strokeWidth="2.3" strokeLinecap="round" />
    </svg>
  );
}

/** Shows the uploaded school logo when one is set, otherwise the built-in crest. */
export function SchoolCrest({ logoUrl, className, ...props }: { logoUrl?: string } & SVGProps<SVGSVGElement>) {
  // eslint-disable-next-line @next/next/no-img-element
  if (logoUrl) return <img className={`${className ?? ""} school-logo-image`.trim()} src={logoUrl} alt="" />;
  return <SchoolMark className={className} {...props} />;
}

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
