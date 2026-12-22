import Link from "next/link";
import { redirect } from "next/navigation";
import { StudentPasswordForm } from "@/components/student-password-form";
import { StudentShell } from "@/components/student-shell";
import { getStudentSession } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

export default async function StudentPortalPage() {
  const session = await getStudentSession();
  if (!session) redirect("/portal");
  const student = session.student;
  const fullName = [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" ");

  return (
    <StudentShell campusName={student.campusName} division={student.campusSlug} pageLabel="My profile" pageSubtitle={student.campusName}>
        <div className="workspace-content">
          <div className="workspace-welcome">
            <div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Student workspace</p><h1>Welcome, {student.firstName}.</h1><p>Your portal identity is linked to admission number {student.admissionNumber}.</p></div>
            <div className="workspace-welcome__seal">♧</div>
          </div>
          <StudentPasswordForm />
          <div className="workspace-panels">
            <section className="workspace-panel">
              <div className="workspace-panel__heading"><div><p className="eyebrow eyebrow--burgundy">Profile details</p><h2>{fullName}</h2></div></div>
              <dl className="student-profile-grid"><div><dt>Admission number</dt><dd>{student.admissionNumber}</dd></div><div><dt>Campus</dt><dd>{student.campusName}</dd></div><div><dt>Status</dt><dd className="student-status student-status--active">{student.status}</dd></div></dl>
              <p className="workspace-footnote">Published report cards are under Report cards. Class notes and assignments are under E-classroom.</p>
            </section>
            <section className="workspace-panel workspace-panel--feature">
              <div className="workspace-panel__heading"><div><p className="eyebrow eyebrow--burgundy">Computer-based tests</p><h2>Same login. Online and LAN.</h2></div><span className="workspace-panel__symbol">⌑</span></div>
              <p>For a school-network exam, open the LAN CBT address provided by your invigilator and sign in with your admission number and this same password. The standalone offline runner is available as a fallback package.</p>
              <Link className="button button--burgundy" href="/cbt-offline.html">Open offline CBT runner <span aria-hidden="true">→</span></Link>
            </section>
          </div>
        </div>
      </StudentShell>
  );
}
