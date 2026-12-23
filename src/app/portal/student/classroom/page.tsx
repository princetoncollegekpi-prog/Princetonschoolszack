import { desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { ClassroomPost } from "@/components/classroom-post";
import { StudentShell } from "@/components/student-shell";
import { db } from "@/db";
import { classroomPosts, subjects } from "@/db/schema";
import { getStudentSession } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

export default async function StudentClassroomPage({ searchParams }: { searchParams: Promise<{ subject?: string }> }) {
  const { subject: only } = await searchParams;
  const session = await getStudentSession();
  if (!session) redirect("/portal");
  const { student } = session;
  const rows = student.classArmId ? await db.select({ post: classroomPosts, subject: subjects.name }).from(classroomPosts).innerJoin(subjects, eq(classroomPosts.subjectId, subjects.id))
    .where(eq(classroomPosts.classArmId, student.classArmId)).orderBy(desc(classroomPosts.createdAt)).limit(200) : [];
  return (
    <StudentShell campusName={student.campusName} division={student.campusSlug} pageLabel="E-classroom" active="classroom">
      <div className="workspace-content score-entry">
        <h1>E-classroom</h1>
        {only && <p><a href="/portal/student/classroom">Show all subjects</a></p>}
        {!rows.length && <p>Nothing has been posted for your class yet.</p>}
        {rows.filter((r) => !only || r.post.subjectId === only).map(({ post, subject }) => <ClassroomPost key={post.id} title={subject} fileHref={`/api/portal/classroom/file?id=${post.id}`} post={{ ...post, hasFile: !!post.filePath, createdAt: post.createdAt.toISOString() }} />)}
      </div>
    </StudentShell>
  );
}
