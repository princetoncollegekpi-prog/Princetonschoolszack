
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import { getSiteContent } from "@/lib/site-content";
import { SITE_URL } from "@/lib/seo";
import "./globals.css";

const baseMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Princeton Schools | The Spirit of Achievement",
    template: "%s · Princeton Schools",
  },
  description:
    "A school community nurturing the spirit of achievement since 1983. Explore Princeton Schools Nursery, Primary and College in Surulere, Lagos.",
  applicationName: "Princeton Schools",
  manifest: "/manifest.webmanifest",
};

/** The browser tab shows the same logo the Super Admin uploaded for the website. */
export async function generateMetadata(): Promise<Metadata> {
  const { logoUrl } = await getSiteContent();
  return {
    ...baseMetadata,
    icons: {
      icon: logoUrl || "/school-icon.svg",
      apple: logoUrl || "/school-icon.svg",
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#7b173e",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
