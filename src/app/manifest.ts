import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Princeton Schools",
    short_name: "Princeton",
    description: "The Spirit of Achievement · Princeton Schools, Surulere, Lagos",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    background_color: "#f8f5ef",
    theme_color: "#7b173e",
    icons: [
      { src: "/school-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "School portal", short_name: "Portal", url: "/portal", icons: [{ src: "/school-icon.svg", sizes: "any", type: "image/svg+xml" }] },
      { name: "Offline CBT", short_name: "Offline CBT", url: "/cbt-offline.html", icons: [{ src: "/school-icon.svg", sizes: "any", type: "image/svg+xml" }] },
      { name: "Admission enquiry", short_name: "Admissions", url: "/#admissions", icons: [{ src: "/school-icon.svg", sizes: "any", type: "image/svg+xml" }] },
    ],
  };
}
