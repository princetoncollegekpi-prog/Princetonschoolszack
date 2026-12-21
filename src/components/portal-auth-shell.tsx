import Link from "next/link";
import type { ReactNode } from "react";
import { SchoolWordmark } from "@/components/school-mark";

/**
 * The ONE layout for every sign-in style page: campus login (students, parents, teachers,
 * staff), Super Admin login, forgot/reset/change password.
 * Same logo bar, same card, same footer; only the words inside change.
 */
export function PortalAuthShell({ backHref = "/portal", backLabel = "← Back to portal", crest, eyebrow, heading, intro, central = false, secureNote, children }: {
  backHref?: string;
  backLabel?: string;
  crest: string;
  eyebrow: string;
  heading: ReactNode;
  intro: string;
  central?: boolean;
  secureNote?: { title: string; detail: string };
  children: ReactNode;
}) {
  return (
    <main className="portal-login-page">
      <div className="portal-login-page__brand"><Link href="/"><SchoolWordmark /></Link><Link href={backHref} className="portal-back">{backLabel}</Link></div>
      <div className={`portal-login-card${central ? " portal-login-card--central" : ""}`}>
        <div className="portal-login-card__crest"><span>{crest}</span></div>
        <p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />{eyebrow}</p>
        <h1>{heading}</h1>
        <p className="portal-login-card__intro">{intro}</p>
        {children}
        {secureNote && <div className="portal-login-card__secure"><span aria-hidden="true">◈</span><span>{secureNote.title}<br /><small>{secureNote.detail}</small></span></div>}
      </div>
      <p className="portal-login-page__footer">Princeton Schools · The Spirit of Achievement</p>
    </main>
  );
}
