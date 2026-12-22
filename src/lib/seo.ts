import type { Metadata } from "next";

/** The one public address of the website. Deliberately not APP_URL, so a setting cannot change canonicals. */
export const SITE_URL = "https://www.princetonschools.com.ng";

export const PUBLIC_PATHS = ["/", "/about", "/academics", "/admissions", "/campuses", "/contact", "/gallery", "/news"];

export function pageMetadata(path: string, title: Metadata["title"], description: string): Metadata {
  return { title, description, alternates: { canonical: `${SITE_URL}${path === "/" ? "" : path}` } };
}
