import { cache } from "react";
import { connection } from "next/server";
import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { websiteContent, websiteSlides } from "@/db/schema";
import { cleanImageUrl } from "@/lib/storage";
import { youtubeId, youtubeWatchUrl } from "@/lib/youtube";

const pexels = (id: number, size: string) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&fit=crop&${size}`;

export const CONTENT_KEYS = ["site.logo", "site.overview", "site.photos", "site.campusImages", "site.academicsImages", "site.gallery"] as const;
export type ContentKey = (typeof CONTENT_KEYS)[number];

export type Overview = { eyebrow: string; headingMain: string; headingAccent: string; lead: string; body: string; signoff: string; signoffNote: string; imageUrl: string };
export type PagePhotos = { learning: string; collageOne: string; collageTwo: string; collageThree: string };
export type SiteContent = { logoUrl: string; overview: Overview; photos: PagePhotos; campusImages: Record<string, string>; academicsImages: Record<string, string>; gallery: GalleryItem[] };
export type GalleryItem = { type: "image" | "video"; url: string; caption: string };
export type HeroSlide = { id: string; image: string; alt: string; eyebrow: string; title: string; copy: string };

export const defaultOverview: Overview = {
  eyebrow: "Welcome to Princeton",
  headingMain: "Good beginnings.",
  headingAccent: "Great possibilities.",
  lead: "For more than four decades, Princeton Schools has been a place for children to learn, find their confidence and discover what they can achieve.",
  body: "We believe education is more than a collection of lessons. It is the steady work of nurturing thoughtful, capable people—one encouraging teacher, one new idea and one brave next step at a time.",
  signoff: "The Princeton Schools community",
  signoffNote: "Learning together since 1983",
  imageUrl: "",
};
export const defaultPhotos: PagePhotos = { learning: "", collageOne: "", collageTwo: "", collageThree: "" };
export const defaultCampusImages: Record<string, string> = {
  nursery: pexels(5905488, "h=760&w=1000"),
  primary: pexels(8617839, "h=760&w=1000"),
  college: pexels(5905554, "h=760&w=1000"),
};
export const MAX_GALLERY_ITEMS = 24;
export const defaultGallery: GalleryItem[] = [
  { type: "image", url: pexels(5905554, "h=900&w=1200"), caption: "Learning with confidence" },
  { type: "image", url: pexels(8617839, "h=900&w=1200"), caption: "Hands-on discovery" },
  { type: "image", url: pexels(25457343, "h=900&w=1200"), caption: "An outdoor classroom" },
  { type: "image", url: pexels(34211745, "h=900&w=1200"), caption: "One school community" },
  { type: "image", url: pexels(5905924, "h=900&w=1200"), caption: "A bright classroom" },
  { type: "image", url: pexels(5905488, "h=900&w=1200"), caption: "Nursery adventures" },
];
export const defaultSlides: HeroSlide[] = [
  { id: "default-1", image: pexels(5905554, "h=1250&w=2200"), alt: "A pupil participates in a lesson beside her teacher", eyebrow: "Learn with confidence", title: "Nurturing the spirit of achievement since 1983.", copy: "A caring school community where curiosity takes root, character grows and every learner is encouraged to do their best." },
  { id: "default-2", image: pexels(8617839, "h=1250&w=2200"), alt: "Students explore a science activity with their teacher", eyebrow: "Discover more", title: "Questions today. Bright possibilities tomorrow.", copy: "Hands-on learning and thoughtful teaching help students connect what they learn to the world around them." },
  { id: "default-3", image: pexels(25457343, "h=1250&w=2200"), alt: "Children learn together in an outdoor classroom", eyebrow: "A community that cares", title: "Every learner deserves room to flourish.", copy: "From the first school day through college, we create a welcoming place to build skills, friendships and self-belief." },
  { id: "default-4", image: pexels(34211745, "h=1250&w=2200"), alt: "School pupils gather together in uniform", eyebrow: "One school. Three journeys.", title: "A strong foundation for every next step.", copy: "Our Nursery, Primary and College divisions support students through each stage of their education." },
  { id: "default-5", image: pexels(5905924, "h=1250&w=2200"), alt: "Students follow a lesson in a bright classroom", eyebrow: "Learn & achieve", title: "Growing thoughtful minds and purposeful futures.", copy: "A balanced education combines strong academics with kindness, responsibility and a spirit of achievement." },
];

const str = (value: unknown, max: number, fallback = "") => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : fallback);
const rec = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** Cleans untrusted JSON for a content key. Used when saving AND when reading, so bad data never reaches a page. */
export function normalizeContent(key: ContentKey, raw: unknown): Record<string, unknown> {
  const value = rec(raw);
  if (key === "site.logo") return { url: cleanImageUrl(value.url) };
  if (key === "site.overview") return {
    eyebrow: str(value.eyebrow, 80, defaultOverview.eyebrow), headingMain: str(value.headingMain, 80, defaultOverview.headingMain), headingAccent: str(value.headingAccent, 80, defaultOverview.headingAccent),
    lead: str(value.lead, 600, defaultOverview.lead), body: str(value.body, 1500, defaultOverview.body), signoff: str(value.signoff, 100, defaultOverview.signoff), signoffNote: str(value.signoffNote, 100, defaultOverview.signoffNote), imageUrl: cleanImageUrl(value.imageUrl),
  };
  if (key === "site.photos") return { learning: cleanImageUrl(value.learning), collageOne: cleanImageUrl(value.collageOne), collageTwo: cleanImageUrl(value.collageTwo), collageThree: cleanImageUrl(value.collageThree) };
  if (key === "site.gallery") {
    const list = Array.isArray(value.items) ? value.items : [];
    const items: GalleryItem[] = [];
    for (const entry of list) { const item = rec(entry); const caption = str(item.caption, 120);
      if (items.length >= MAX_GALLERY_ITEMS) break;
      if (item.type === "video") { const id = youtubeId(item.url); if (id) items.push({ type: "video", url: youtubeWatchUrl(id), caption }); continue; }
      const url = cleanImageUrl(item.url); if (url) items.push({ type: "image", url, caption }); }
    return { items };
  }
  const images: Record<string, string> = {};
  for (const [slug, url] of Object.entries(value)) { const clean = cleanImageUrl(url); if (/^[a-z0-9-]{2,80}$/.test(slug) && clean) images[slug] = clean; }
  return images;
}

const loadSiteContent = cache(async (): Promise<SiteContent> => {
  const fallback: SiteContent = { logoUrl: "", overview: defaultOverview, photos: defaultPhotos, campusImages: defaultCampusImages, academicsImages: defaultCampusImages, gallery: defaultGallery };
  try {
    const rows = await db.select({ key: websiteContent.key, value: websiteContent.value }).from(websiteContent).where(inArray(websiteContent.key, [...CONTENT_KEYS]));
    const byKey = new Map(rows.map((row) => [row.key, row.value]));
    const get = (key: ContentKey) => normalizeContent(key, byKey.get(key));
    const campusImages = { ...defaultCampusImages, ...(get("site.campusImages") as Record<string, string>) };
    return {
      logoUrl: String(get("site.logo").url ?? ""),
      overview: { ...defaultOverview, ...(get("site.overview") as Overview) },
      photos: { ...defaultPhotos, ...(get("site.photos") as PagePhotos) },
      campusImages,
      // Academics cards use their own picture when set, otherwise the campus card picture.
      academicsImages: { ...campusImages, ...(get("site.academicsImages") as Record<string, string>) },
      // An empty gallery falls back to the default school photos, like hero slides do.
      gallery: ((get("site.gallery").items as GalleryItem[] | undefined) ?? []).length ? (get("site.gallery").items as GalleryItem[]) : defaultGallery,
    };
  } catch (error) {
    console.error("Website content could not be loaded; showing defaults.", error);
    return fallback;
  }
});

/** Opts the calling page into request-time rendering so edits appear immediately instead of being frozen at build time. */
export async function getSiteContent() {
  await connection();
  return loadSiteContent();
}

export async function getHeroSlides(): Promise<HeroSlide[]> {
  await connection();
  try {
    const rows = await db.select().from(websiteSlides).where(eq(websiteSlides.active, true)).orderBy(asc(websiteSlides.sortOrder), asc(websiteSlides.createdAt));
    const slides = rows.map((row) => ({ id: row.id, image: row.imageUrl, alt: row.altText, eyebrow: row.eyebrow ?? "", title: row.headline, copy: row.caption ?? "" }));
    return slides.length ? slides : defaultSlides;
  } catch (error) {
    console.error("Hero slides could not be loaded; showing defaults.", error);
    return defaultSlides;
  }
}
