import { redirect } from "next/navigation";
import { StudentPasswordForm } from "@/components/student-password-form";
import { StudentShell } from "@/components/student-shell";
import { getStudentSession } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

export default async function StudentProfilePage() {
  const session = await getStudentSession();
  if (!session) redirect("/portal");
  const s = session.student;
  return (
    <StudentShell campusName={s.campusName} division={s.campusSlug} pageLabel="My Profile" active="profile">
      <div className="classic__panel"><h2>My Profile</h2><p>Admission number: {s.admissionNumber}<br />Campus: {s.campusName}</p><StudentPasswordForm /></div>
    </StudentShell>
  );
}
