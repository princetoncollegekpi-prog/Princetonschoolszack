import Link from "next/link";
import type { ReactNode } from "react";
import { SchoolWordmark } from "@/components/school-mark";
import { SiteHeader } from "@/components/site-header";

export function PublicPage({ eyebrow, title, intro, children }: { eyebrow: string; title: ReactNode; intro?: string; children: ReactNode }) {
  return (
    <main className="public-route">
      <SiteHeader variant="page" />
      <section className="public-page-hero">
        <div className="page-width">
          <p className="eyebrow eyebrow--gold"><span className="eyebrow__line" />{eyebrow}</p>
          <h1>{title}</h1>
          {intro && <p>{intro}</p>}
        </div>
      </section>
      <section className="section public-page-body"><div className="page-width">{children}</div></section>
      <footer className="site-footer">
        <div className="page-width site-footer__main">
          <div className="site-footer__brand"><Link href="/"><SchoolWordmark /></Link><p>Nurturing the spirit of achievement since 1983.</p><span className="site-footer__motto">Learn · Grow · Achieve</span></div>
          <div className="site-footer__links"><h3>Explore</h3><Link href="/about">About us</Link><Link href="/campuses">Our campuses</Link><Link href="/academics">Academics</Link><Link href="/news">News & events</Link><Link href="/gallery">Gallery</Link></div>
          <div className="site-footer__links"><h3>Get in touch</h3><Link href="/admissions">Admissions enquiry</Link><Link href="/portal">Parent & student portal</Link><Link href="/contact">Contact information</Link></div>
          <div className="site-footer__note"><span className="site-footer__gold-dot" /><p>One school community. Three pathways. A shared spirit of achievement.</p><Link href="/admissions" className="text-link text-link--light">Start an enquiry <span aria-hidden="true">↗</span></Link></div>
        </div>
        <div className="page-width site-footer__bottom"><span>© {new Date().getFullYear()} Princeton Schools. All rights reserved.</span><span>Surulere · Lagos, Nigeria</span><Link href="/">Back to home ↑</Link></div>
      </footer>
    </main>
  );
}
