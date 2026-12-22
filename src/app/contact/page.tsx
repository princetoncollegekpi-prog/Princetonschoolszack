import { pageMetadata } from "@/lib/seo";
import { PublicPage } from "@/components/public-page";

export const metadata = pageMetadata("/contact", "Contact Us", "Contact Princeton Schools at 9/33 Olatunde Omole Street, Surulere, Lagos, for admissions and general enquiries.");
export default function ContactPage() {
  return (
    <PublicPage eyebrow="Contact Princeton" title={<>We’re here<br /><em>to help.</em></>} intro="Reach the school office for admissions, campus placement, portal support or general enquiries.">
      <div className="public-contact-grid">
        <article className="public-prose-card"><h2>School office</h2><address className="public-address">9/33 Olatunde Omole Street<br />Surulere, Lagos, Nigeria</address><p>Please contact the relevant campus admissions office where an email address has been configured. Portal and CBT technical support is handled through the school administrator.</p><a className="button button--burgundy" href="https://maps.google.com/?q=9%2F33+Olatunde+Omole+Street%2C+Surulere%2C+Lagos" target="_blank" rel="noreferrer">Open Google Maps <span aria-hidden="true">↗</span></a></article>
        <div className="map-frame public-map"><iframe title="Map showing Princeton Schools in Surulere, Lagos" src="https://maps.google.com/maps?q=9%2F33%20Olatunde%20Omole%20Street%2C%20Surulere%2C%20Lagos&t=&z=14&ie=UTF8&iwloc=&output=embed" loading="lazy" referrerPolicy="no-referrer-when-downgrade" /><div className="map-frame__label"><span className="map-frame__pin">P</span><span><strong>Princeton Schools</strong><small>Surulere · Lagos</small></span></div></div>
      </div>
    </PublicPage>
  );
}
