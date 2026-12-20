import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Princeton Schools | The Spirit of Achievement",
    template: "%s · Princeton Schools",
  },
  description: "A school community nurturing the spirit of achievement since 1983. Explore Princeton Schools Nursery, Primary and College in Surulere, Lagos.",
  applicationName: "Princeton Schools",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#7b173e",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}<ServiceWorkerRegister /></body>
    </html>
  );
}
