"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const slides = [
  {
    image: "https://images.pexels.com/photos/5905554/pexels-photo-5905554.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1250&w=2200",
    alt: "A pupil participates in a lesson beside her teacher",
    eyebrow: "Learn with confidence",
    title: "Nurturing the spirit of achievement since 1983.",
    copy: "A caring school community where curiosity takes root, character grows and every learner is encouraged to do their best.",
  },
  {
    image: "https://images.pexels.com/photos/8617839/pexels-photo-8617839.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1250&w=2200",
    alt: "Students explore a science activity with their teacher",
    eyebrow: "Discover more",
    title: "Questions today. Bright possibilities tomorrow.",
    copy: "Hands-on learning and thoughtful teaching help students connect what they learn to the world around them.",
  },
  {
    image: "https://images.pexels.com/photos/25457343/pexels-photo-25457343.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1250&w=2200",
    alt: "Children learn together in an outdoor classroom",
    eyebrow: "A community that cares",
    title: "Every learner deserves room to flourish.",
    copy: "From the first school day through college, we create a welcoming place to build skills, friendships and self-belief.",
  },
  {
    image: "https://images.pexels.com/photos/34211745/pexels-photo-34211745.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1250&w=2200",
    alt: "School pupils gather together in uniform",
    eyebrow: "One school. Three journeys.",
    title: "A strong foundation for every next step.",
    copy: "Our Nursery, Primary and College divisions support students through each stage of their education.",
  },
  {
    image: "https://images.pexels.com/photos/5905924/pexels-photo-5905924.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1250&w=2200",
    alt: "Students follow a lesson in a bright classroom",
    eyebrow: "Learn & achieve",
    title: "Growing thoughtful minds and purposeful futures.",
    copy: "A balanced education combines strong academics with kindness, responsibility and a spirit of achievement.",
  },
];

export function HeroCarousel() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => setActive((current) => (current + 1) % slides.length), 6500);
    return () => window.clearInterval(timer);
  }, [paused]);

  const step = (direction: number) => setActive((current) => (current + direction + slides.length) % slides.length);
  const slide = slides[active];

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
          key={item.image}
          role="img"
          aria-label={item.alt}
          aria-hidden={index !== active}
          style={{ backgroundImage: `linear-gradient(90deg, rgba(39, 8, 30, .88) 0%, rgba(39, 8, 30, .62) 40%, rgba(13, 32, 65, .12) 100%), linear-gradient(0deg, rgba(15, 24, 50, .2), transparent 55%), url("${item.image}")` }}
        />
      ))}
      <div className="hero__content page-width" key={slide.title}>
        <div className="hero__copy">
          <p className="eyebrow eyebrow--gold"><span className="eyebrow__line"></span>{slide.eyebrow}</p>
          <h1>{slide.title}</h1>
          <p className="hero__lead">{slide.copy}</p>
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
            <button key={item.image} type="button" className={index === active ? "hero__dot hero__dot--active" : "hero__dot"} aria-label={`Show slide ${index + 1}: ${item.eyebrow}`} aria-selected={index === active} role="tab" onClick={() => setActive(index)} />
          ))}
        </div>
        <button className="hero__arrow" type="button" aria-label="Next slide" onClick={() => step(1)}><span aria-hidden="true">→</span></button>
      </div>
      <div className="hero__slide-count"><span>0{active + 1}</span><i></i>0{slides.length}</div>
    </section>
  );
}
