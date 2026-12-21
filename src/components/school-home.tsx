import Link from "next/link";
import { AdmissionsForm } from "@/components/admissions-form";
import { GalleryTile } from "@/components/gallery-tile";
import { HeroCarousel } from "@/components/hero-carousel";
import { SchoolCrest, SchoolWordmark } from "@/components/school-mark";
import type { GalleryItem, HeroSlide, Overview, PagePhotos } from "@/lib/site-content";
import { SiteHeader } from "@/components/site-header";

type CampusTile = { slug: string; name: string; division: string; description: string; address: string };
type Notice = { id: string; imageUrl: string | null; title: string; body: string; createdAt: string; campusName: string | null };
type Event = { id: string; imageUrl: string | null; title: string; summary: string; startsAt: string; location: string | null; campusName: string | null };

function Arrow() { return <span aria-hidden="true">↗</span>; }

type HomeContent = { logoUrl: string; overview: Overview; photos: PagePhotos; campusImages: Record<string, string>; slides: HeroSlide[]; gallery: GalleryItem[] };

const photoStyle = (url: string, overlay: string) => (url ? { backgroundImage: `${overlay}url("${url}")` } : undefined);

export function SchoolHome({ campuses, notices, events, content }: { campuses: CampusTile[]; notices: Notice[]; events: Event[]; content: HomeContent }) {
  const { overview, photos, campusImages, logoUrl } = content;
  return (
    <main>
      <div id="top" />
      <HeroCarousel slides={content.slides} />
      <SiteHeader />

      <section className="heritage-strip" aria-label="Our school">
        <div className="page-width heritage-strip__inner">
          <span><i className="heritage-dot" /> Three divisions, one community</span>
          <span className="heritage-strip__center">The Spirit of Achievement</span>
          <span>Surulere, Lagos <b>·</b> Est. 1983</span>
        </div>
      </section>

      <section className="section about-section" id="about">
        <div className="page-width about-grid">
          <div className="about-visual">
            <div className="about-visual__photo" role="img" aria-label="A teacher supporting students as they learn" style={photoStyle(overview.imageUrl, "linear-gradient(180deg, rgba(13,30,68,.04), rgba(20,33,51,.17)), ")} />
            <div className="about-visual__crest"><SchoolCrest logoUrl={logoUrl} className="about-visual__mark" /><span>THE SPIRIT<br />OF ACHIEVEMENT</span></div>
            <div className="about-visual__caption"><span>01 / 03</span><span>A community with purpose</span></div>
          </div>
          <div className="about-copy">
            <p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />{overview.eyebrow}</p>
            <h2>{overview.headingMain}<br /><em>{overview.headingAccent}</em></h2>
            <p className="about-copy__lead">{overview.lead}</p>
            <p>{overview.body}</p>
            <div className="about-signoff"><span className="about-signoff__rule" /><span><strong>{overview.signoff}</strong><small>{overview.signoffNote}</small></span></div>
            <Link className="text-link" href="/academics">Our approach to learning <Arrow /></Link>
          </div>
        </div>
      </section>

      <section className="section campus-section" id="campuses">
        <div className="page-width">
          <div className="section-heading section-heading--split">
            <div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Find your place</p><h2>One school.<br /><em>Three journeys.</em></h2></div>
            <p>Every stage has its own discoveries. Choose a division to find out more, begin an admission enquiry or go to its secure school portal.</p>
          </div>
          <div className="campus-grid">
            {campuses.map((campus, index) => (
              <article className="campus-card" key={campus.slug}>
                <div className="campus-card__photo" role="img" aria-label={`${campus.name} learning community`} style={{ backgroundImage: `linear-gradient(0deg, rgba(16,29,55,.72), transparent 75%), url("${campusImages[campus.slug] ?? campusImages.college}")` }}>
                  <span className="campus-card__number">0{index + 1}</span>
                  <span className="campus-card__division">{campus.division}</span>
                </div>
                <div className="campus-card__body">
                  <h3>{campus.name}</h3>
                  <p>{campus.description}</p>
                  <div className="campus-card__links"><Link href={`#admissions`} className="text-link">Explore admissions <Arrow /></Link><Link aria-label={`${campus.name} portal login`} href={`/portal/${campus.slug}/login`} className="campus-card__portal">Portal login <span aria-hidden="true">→</span></Link></div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section academics-section" id="academics">
        <div className="page-width academics-grid">
          <div className="academics-copy">
            <p className="eyebrow eyebrow--gold"><span className="eyebrow__line" />How we learn</p>
            <h2>Knowledge with<br /><em>character.</em></h2>
            <p>We want our students to leave each stage with a strong academic foundation and the confidence to use it well. Our approach makes room for careful thinking, creativity and respect for others.</p>
            <Link className="button button--outline-light academics-copy__link" href="/admissions">Ask about our academics <Arrow /></Link>
          </div>
          <div className="principles-grid">
            <article className="principle-card"><span className="principle-card__number">01</span><span className="principle-card__icon" aria-hidden="true">✳</span><h3>Curiosity</h3><p>Encouraging students to ask thoughtful questions and keep exploring.</p></article>
            <article className="principle-card"><span className="principle-card__number">02</span><span className="principle-card__icon" aria-hidden="true">◈</span><h3>Character</h3><p>Practising kindness, responsibility and respect in our school community.</p></article>
            <article className="principle-card"><span className="principle-card__number">03</span><span className="principle-card__icon" aria-hidden="true">↗</span><h3>Achievement</h3><p>Recognising effort, building confidence and celebrating steady progress.</p></article>
          </div>
        </div>
      </section>

      <section className="section learning-section">
        <div className="page-width learning-grid">
          <div className="learning-copy"><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />More than a classroom</p><h2>Learning grows<br />when we <em>belong.</em></h2></div>
          <div className="learning-detail"><p>Our school brings children, families and educators together around a shared purpose: helping every learner make meaningful progress.</p><div className="learning-detail__line" /><p>We value partnership with parents, steady communication and an environment where a student can be known as an individual—not just a name on a class list.</p><Link href="/contact" className="text-link">Come and meet us <Arrow /></Link></div>
          <div className="learning-image" role="img" aria-label="Children learning together" style={photoStyle(photos.learning, "linear-gradient(0deg, rgba(13,38,78,.1), transparent), ")} />
        </div>
      </section>

      <section className="section school-life-section" id="news">
        <div className="page-width">
          <div className="section-heading section-heading--split">
            <div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Around Princeton</p><h2>School life, <em>together.</em></h2></div>
            <p>Updates and dates published by the school will appear here. Check back for the latest from our campuses.</p>
          </div>
          <div className="life-grid">
            <div className="life-column"><div className="life-column__heading"><h3>Latest news</h3><span>{notices.length.toString().padStart(2, "0")} notices</span></div>
              {notices.length ? notices.map((notice) => <article className="notice-card" key={notice.id}>{notice.imageUrl && <div className="notice-card__image" role="img" aria-label={notice.title} style={{ backgroundImage: `url("${notice.imageUrl}")` }} />}<div className="notice-card__meta"><span>{notice.campusName ?? "Princeton Schools"}</span><time dateTime={notice.createdAt}>{new Date(notice.createdAt).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}</time></div><h4>{notice.title}</h4><p>{notice.body.length > 200 ? `${notice.body.slice(0, 200)}…` : notice.body}</p></article>) : <div className="empty-public"><span className="empty-public__mark">✳</span><strong>Fresh news is on its way.</strong><p>When a school announcement is published, it will be shared here.</p></div>}
            </div>
            <div className="life-column"><div className="life-column__heading"><h3>Upcoming events</h3><span>{events.length.toString().padStart(2, "0")} dates</span></div>
              {events.length ? events.map((event) => <article className="event-card" key={event.id}><div className="event-card__date"><span>{new Date(event.startsAt).toLocaleDateString("en-NG", { month: "short" }).toUpperCase()}</span><strong>{new Date(event.startsAt).toLocaleDateString("en-NG", { day: "2-digit" })}</strong></div><div>{event.imageUrl && <div className="event-card__image" role="img" aria-label={event.title} style={{ backgroundImage: `url("${event.imageUrl}")` }} />}<p className="event-card__meta">{event.campusName ?? "All campuses"}{event.location ? ` · ${event.location}` : ""}</p><h4>{event.title}</h4><p>{event.summary}</p></div></article>) : <div className="empty-public"><span className="empty-public__mark">◷</span><strong>Nothing scheduled just yet.</strong><p>Published school dates will be listed here as soon as they are available.</p></div>}
            </div>
          </div>
        </div>
      </section>

      <section className="section gallery-section" id="gallery">
        <div className="page-width">
          <div className="section-heading section-heading--split">
            <div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Moments at Princeton</p><h2>Our school, <em>in pictures.</em></h2></div>
            <p>A glimpse of classroom discovery, friendships and everyday achievement across our campuses.</p>
          </div>
          <div className="gallery-grid gallery-grid--home">
            {content.gallery.slice(0, 6).map((item, index) => <GalleryTile key={`${item.url}-${index}`} item={item} />)}
          </div>
          <Link className="text-link gallery-section__link" href="/gallery">View the full gallery <Arrow /></Link>
        </div>
      </section>

      <section className="photo-story" aria-label="School-life photography">
        <div className="photo-story__heading page-width"><p className="eyebrow eyebrow--gold"><span className="eyebrow__line" />A place to discover</p><h2>Big ideas begin<br /><em>with a first step.</em></h2><Link href="/admissions" className="button button--gold">Take that first step <Arrow /></Link></div>
        <div className="photo-story__collage"><div className="photo-story__image photo-story__image--one" style={photoStyle(photos.collageOne, "")} /><div className="photo-story__image photo-story__image--two" style={photoStyle(photos.collageTwo, "")} /><div className="photo-story__image photo-story__image--three" style={photoStyle(photos.collageThree, "")} /></div>
        
      </section>

      <section className="section partnership-section">
        <div className="page-width partnership-card">
          <div className="partnership-card__crest"><SchoolCrest logoUrl={logoUrl} /></div>
          <div><p className="eyebrow eyebrow--gold"><span className="eyebrow__line" />A partnership with purpose</p><h2>Every great school journey begins with a conversation.</h2><p>Share what you are looking for. Our admissions team will connect you with the right campus.</p></div>
          <Link className="button button--gold" href="/admissions">Talk to admissions <Arrow /></Link>
        </div>
      </section>

      <section className="section faq-section">
        <div className="page-width faq-grid">
          <div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />A few helpful answers</p><h2>Good to <em>know.</em></h2><p>Still have a question? Send our team a note and we’ll point you in the right direction.</p><Link href="/contact" className="text-link">Contact the school <Arrow /></Link></div>
          <div className="faq-list">
            <details><summary>Which school divisions can I enquire about?<span aria-hidden="true">+</span></summary><p>Princeton Schools has Nursery, Primary and College divisions. Choose the campus that best fits your child in the enquiry form and the right admissions team will receive your message.</p></details>
            <details><summary>What happens after I send an enquiry?<span aria-hidden="true">+</span></summary><p>You will receive a reference number on screen. The enquiry is recorded for the selected campus; admissions staff can follow up using the contact details you provide.</p></details>
            <details><summary>How do parents and students access the portal?<span aria-hidden="true">+</span></summary><p>Choose the relevant campus from the portal sign-in page, then sign in with the role and account assigned to you by the school.</p></details>
            <details><summary>Where is Princeton Schools located?<span aria-hidden="true">+</span></summary><p>Our listed school address is 9/33 Olatunde Omole Street, Surulere, Lagos. Please contact the school before travelling if you need directions.</p></details>
          </div>
        </div>
      </section>

      <section className="section admissions-section" id="admissions">
        <div className="page-width admissions-grid">
          <div className="admissions-intro"><p className="eyebrow eyebrow--gold"><span className="eyebrow__line" />Your next chapter</p><h2>Let’s find the<br /><em>right beginning.</em></h2><p>Tell us a little about your family and the campus you are considering. Your enquiry will be routed only to that campus’s admissions team.</p><div className="admissions-aside"><span className="admissions-aside__number">↗</span><p><strong>A personal response.</strong><br />Every enquiry receives a unique reference so we can help you follow up.</p></div><p className="admissions-intro__privacy">Your information is used to respond to your admission enquiry and is not displayed publicly.</p></div>
          <AdmissionsForm campuses={campuses.map(({ slug, name }) => ({ slug, name }))} />
        </div>
      </section>

      <section className="section contact-section" id="contact">
        <div className="page-width contact-grid">
          <div className="contact-copy"><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Come say hello</p><h2>We’re here<br /><em>to help.</em></h2><p>Whether you are exploring admissions, reconnecting with school or looking for campus information, our team can help you find the next step.</p><div className="contact-address"><span className="contact-address__icon">⌖</span><div><span>Visit Princeton Schools</span><address>9/33 Olatunde Omole Street<br />Surulere, Lagos, Nigeria</address></div></div><a className="text-link" href="https://maps.google.com/?q=9%2F33+Olatunde+Omole+Street%2C+Surulere%2C+Lagos" target="_blank" rel="noreferrer">Open directions in Google Maps <Arrow /></a></div>
          <div className="map-frame"><iframe title="Map showing the Surulere, Lagos area" src="https://maps.google.com/maps?q=9%2F33%20Olatunde%20Omole%20Street%2C%20Surulere%2C%20Lagos&t=&z=14&ie=UTF8&iwloc=&output=embed" loading="lazy" referrerPolicy="no-referrer-when-downgrade" /><div className="map-frame__label"><span className="map-frame__pin">P</span><span><strong>Princeton Schools</strong><small>Surulere · Lagos</small></span></div></div>
        </div>
      </section>

      <footer className="site-footer">
        <div className="page-width site-footer__main">
          <div className="site-footer__brand"><Link href="/"><SchoolWordmark /></Link><p>Nurturing the spirit of achievement since 1983.</p><span className="site-footer__motto">Learn · Grow · Achieve</span></div>
          <div className="site-footer__links"><h3>Explore</h3><Link href="/about">About us</Link><Link href="/campuses">Our campuses</Link><Link href="/academics">Academics</Link><Link href="/news">News & events</Link><Link href="/gallery">Gallery</Link></div>
          <div className="site-footer__links"><h3>Get in touch</h3><Link href="/admissions">Admissions enquiry</Link><Link href="/portal">Parent & student portal</Link><Link href="https://maps.google.com/?q=9%2F33+Olatunde+Omole+Street%2C+Surulere%2C+Lagos" target="_blank" rel="noreferrer">Find us in Surulere</Link></div>
          <div className="site-footer__note"><span className="site-footer__gold-dot" /><p>One school community. Three pathways. A shared spirit of achievement.</p><Link href="/admissions" className="text-link text-link--light">Start an enquiry <Arrow /></Link></div>
        </div>
        <div className="page-width site-footer__bottom"><span>© {new Date().getFullYear()} Princeton Schools. All rights reserved.</span><span>Surulere · Lagos, Nigeria</span><Link href="/">Back to top ↑</Link></div>
      </footer>
    </main>
  );
}
