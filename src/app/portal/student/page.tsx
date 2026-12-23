import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { CommunicationBook } from "@/components/communication-book";
import { RecordAvatar } from "@/components/record-photo";
import { StudentShell } from "@/components/student-shell";
import { db } from "@/db";
import { classSubjects, staff, subjects, teacherAssignments } from "@/db/schema";
import { getStudentSession } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

export default async function StudentPortalPage() {
  const session = await getStudentSession();
  if (!session) redirect("/portal");
  const s = session.student;
  const rows = s.classArmId ? await db.select({ id: subjects.id, subject: subjects.name, teacher: staff.fullName, photo: staff.photographUrl })
    .from(classSubjects).innerJoin(subjects, eq(classSubjects.subjectId, subjects.id))
    .leftJoin(teacherAssignments, and(eq(teacherAssignments.classArmId, classSubjects.classArmId), eq(teacherAssignments.subjectId, classSubjects.subjectId), eq(teacherAssignments.active, true)))
    .leftJoin(staff, eq(teacherAssignments.staffId, staff.id))
    .where(and(eq(classSubjects.classArmId, s.classArmId), eq(classSubjects.active, true))).orderBy(subjects.name) : [];
  const list = [...new Map(rows.map((r) => [r.id, r])).values()];
  return (
    <StudentShell campusName={s.campusName} division={s.campusSlug} pageLabel="Home">
      <div className="classic__home">
        <div className="score-entry"><h1>Communication Book</h1><CommunicationBook /></div>
        <aside><h2>EClassroom</h2><div className="classic__teachers">{list.map((r) => <Link key={r.id} href={`/portal/student/classroom?subject=${r.id}`} title={r.teacher ?? ""}><RecordAvatar url={r.photo} name={r.teacher ?? r.subject} />{r.subject}</Link>)}</div></aside>
      </div>
    </StudentShell>
  );
}
