import type { MetadataRoute } from "next";

const base = (process.env.APP_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/portal", "/api/"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
