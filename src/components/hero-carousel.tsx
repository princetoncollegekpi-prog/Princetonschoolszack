"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Slide = { id: string; image: string; alt: string; eyebrow: string; title: string; copy: string };

export function HeroCarousel({ slides }: { slides: Slide[] }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => setActive((current) => (current + 1) % slides.length), 6500);
    return () => window.clearInterval(timer);
  }, [paused, slides.length]);

  const step = (direction: number) => setActive((current) => (current + direction + slides.length) % slides.length);
  const slide = slides[active % slides.length];

  return (
    <section
      className="hero"
      aria-label="Princeton Schools introduction"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false); }}
    >
      {slides.map((item, index) => (
        <div
          className={`hero__image ${index === active ? "hero__image--active" : ""}`}
          key={item.id}
          role="img"
          aria-label={item.alt}
          aria-hidden={index !== active}
          style={{ backgroundImage: `linear-gradient(90deg, rgba(39, 8, 30, .88) 0%, rgba(39, 8, 30, .62) 40%, rgba(13, 32, 65, .12) 100%), linear-gradient(0deg, rgba(15, 24, 50, .2), transparent 55%), url("${item.image}")` }}
        />
      ))}
      <div className="hero__content page-width" key={slide.id}>
        <div className="hero__copy">
          {slide.eyebrow && <p className="eyebrow eyebrow--gold"><span className="eyebrow__line"></span>{slide.eyebrow}</p>}
          <h1>{slide.title}</h1>
          {slide.copy && <p className="hero__lead">{slide.copy}</p>}
          <div className="hero__actions">
            <Link className="button button--gold" href="/admissions">Begin your journey <span aria-hidden="true">↗</span></Link>
            <Link className="hero__secondary" href="/campuses">Explore our campuses <span aria-hidden="true">↓</span></Link>
          </div>
          <div className="hero__heritage"><span className="hero__heritage-mark">{Math.max(0, new Date().getFullYear() - 1983)}</span><span><strong>Years of learning and achievement</strong><small>One school community since 1983</small></span></div>
        </div>
      </div>
      <div className="hero__controls" aria-label="Hero slideshow controls">
        <button className="hero__arrow" type="button" aria-label="Previous slide" onClick={() => step(-1)}><span aria-hidden="true">←</span></button>
        <div className="hero__dots" role="tablist" aria-label="Choose a slide">
          {slides.map((item, index) => (
            <button key={item.id} type="button" className={index === active ? "hero__dot hero__dot--active" : "hero__dot"} aria-label={`Show slide ${index + 1}: ${item.eyebrow || item.title}`} aria-selected={index === active} role="tab" onClick={() => setActive(index)} />
          ))}
        </div>
        <button className="hero__arrow" type="button" aria-label="Next slide" onClick={() => step(1)}><span aria-hidden="true">→</span></button>
      </div>
      <div className="hero__slide-count"><span>0{active + 1}</span><i></i>0{slides.length}</div>
    </section>
  );
}
