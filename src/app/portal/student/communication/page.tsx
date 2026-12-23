import { redirect } from "next/navigation";
import { CommunicationBook } from "@/components/communication-book";
import { StudentShell } from "@/components/student-shell";
import { getStudentSession } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

export default async function StudentCommunicationPage() {
  const session = await getStudentSession();
  if (!session) redirect("/portal");
  return (
    <StudentShell campusName={session.student.campusName} division={session.student.campusSlug} pageLabel="Communication book" active="communication">
      <div className="workspace-content score-entry"><h1>Communication book</h1><CommunicationBook /></div>
    </StudentShell>
  );
}
