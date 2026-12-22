import type { MetadataRoute } from "next";

const base = (process.env.APP_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");

/** Public website pages only. Portal and API addresses are never listed. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/about", "/academics", "/admissions", "/campuses", "/contact", "/gallery", "/news"].map((path) => ({ url: `${base}${path}` }));
}
