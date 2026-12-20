import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/logout-button";
import { SchoolWordmark } from "@/components/school-mark";
import { getStudentSession } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

export default async function StudentPortalPage() {
  const session = await getStudentSession();
  if (!session) redirect("/portal");
  const student = session.student;
  const fullName = [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" ");

  return (
    <main className="workspace-page">
      <aside className="workspace-sidebar">
        <Link className="workspace-sidebar__brand" href="/"><SchoolWordmark compact /></Link>
        <div className="workspace-sidebar__campus"><span>{student.campusSlug} division</span><strong>{student.campusName}</strong></div>
        <nav aria-label="Student workspace">
          <Link className="workspace-nav-link workspace-nav-link--active" href="/portal/student"><span>◈</span> My portal</Link>
          <Link className="workspace-nav-link" href="/cbt-offline.html"><span>⌑</span> Offline CBT runner</Link>
          <Link className="workspace-nav-link" href="/portal"><span>▧</span> Campus portals</Link>
        </nav>
        <div className="workspace-sidebar__bottom"><p>Your school username and password are the same details used for the LAN CBT.</p><LogoutButton /></div>
      </aside>
      <section className="workspace-main">
        <header className="workspace-topbar"><div><span className="workspace-topbar__crumb">Student portal <span>/</span> My profile</span><p>{student.campusName}</p></div><Link href="/" className="workspace-topbar__public">View school website ↗</Link></header>
        <div className="workspace-content">
          <div className="workspace-welcome">
            <div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Student workspace</p><h1>Welcome, {student.firstName}.</h1><p>Your portal identity is linked to admission number {student.admissionNumber} and username {student.username ?? "not issued"}.</p></div>
            <div className="workspace-welcome__seal">♧</div>
          </div>
          <div className="workspace-panels">
            <section className="workspace-panel">
              <div className="workspace-panel__heading"><div><p className="eyebrow eyebrow--burgundy">Profile details</p><h2>{fullName}</h2></div></div>
              <dl className="student-profile-grid"><div><dt>Admission number</dt><dd>{student.admissionNumber}</dd></div><div><dt>Username</dt><dd>{student.username ?? "Pending"}</dd></div><div><dt>Campus</dt><dd>{student.campusName}</dd></div><div><dt>Status</dt><dd className="student-status student-status--active">{student.status}</dd></div></dl>
              <p className="workspace-footnote">Report cards, assignments and online exams will appear here as those modules are published by the school.</p>
            </section>
            <section className="workspace-panel workspace-panel--feature">
              <div className="workspace-panel__heading"><div><p className="eyebrow eyebrow--burgundy">Computer-based tests</p><h2>Same login. Online and LAN.</h2></div><span className="workspace-panel__symbol">⌑</span></div>
              <p>For a school-network exam, open the LAN CBT address provided by your invigilator and sign in with this same username and password. The standalone offline runner is available as a fallback package.</p>
              <Link className="button button--burgundy" href="/cbt-offline.html">Open offline CBT runner <span aria-hidden="true">→</span></Link>
            </section>
          </div>
        </div>
      </section>
    </main>
  );
}
