import Link from "next/link";
import { SchoolWordmark } from "@/components/school-mark";

const navigation = [
  ["About us", "/about"],
  ["Our campuses", "/campuses"],
  ["Admissions", "/admissions"],
  ["Academics", "/academics"],
  ["News & events", "/news"],
  ["Gallery", "/gallery"],
  ["Contact", "/contact"],
] as const;

export function SiteHeader({ variant = "home" }: { variant?: "home" | "page" }) {
  return (
    <header className={variant === "page" ? "site-header site-header--page" : "site-header"}>
      <div className="site-header__inner">
        <Link className="site-header__brand" href="/" aria-label="Princeton Schools home">
          <SchoolWordmark />
        </Link>
        <nav className="site-header__nav" aria-label="Main navigation">
          {navigation.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
        </nav>
        <div className="site-header__actions">
          <Link className="button button--outline-light site-header__admissions" href="/admissions">Apply now <span aria-hidden="true">↗</span></Link>
          <Link className="button button--blue site-header__portal" href="/portal">Portal sign in <span aria-hidden="true">→</span></Link>
        </div>
        <details className="site-header__mobile">
          <summary aria-label="Open navigation menu"><span></span><span></span></summary>
          <nav aria-label="Mobile navigation">
            {navigation.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
            <Link href="/admissions">Apply now</Link>
            <Link href="/portal">Portal sign in</Link>
          </nav>
        </details>
      </div>
    </header>
  );
}
