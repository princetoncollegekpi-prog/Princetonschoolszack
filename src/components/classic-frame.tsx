import Link from "next/link";
import type { ReactNode } from "react";
import { LogoutButton } from "@/components/logout-button";
import { RecordAvatar } from "@/components/record-photo";

export function ClassicFrame({ kind, photo, name, caption, menu, children }: { kind: "staff" | "student"; photo?: string | null; name: string; caption?: string; menu: ReactNode; children: ReactNode }) {
  return (
    <main className={`classic classic--${kind}`}>
      <aside className="classic__side">
        <div className="classic__photo"><RecordAvatar url={photo} name={name} /></div>
        <p className="classic__name">Welcome {name}{caption && <><br />{caption}</>}</p>
        <nav>{menu}</nav>
        <div className="classic__out"><LogoutButton /><Link href="/">School website</Link></div>
      </aside>
      <section className="classic__main">{children}</section>
    </main>
  );
}
