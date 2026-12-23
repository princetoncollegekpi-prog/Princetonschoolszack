import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { CampusShell } from "@/components/campus-shell";
import { db } from "@/db";
import { cbtAttempts, cbtExaminations, students } from "@/db/schema";
import { classroomStaff } from "@/lib/classroom-access";

export const dynamic = "force-dynamic";

export default async function AnalyseCbtPage({ params }: { params: Promise<{ campus: string }> }) {
  const { campus: slug } = await params;
  const c = await classroomStaff(slug);
  if (!c?.me.campus) redirect(`/portal/${slug}/login`);
  const arms = [...new Set(c.pairs.map((p) => p.classArmId))];
  const rows = c.manager || arms.length ? await db.select({ exam: cbtExaminations, score: cbtAttempts.score, first: students.firstName, last: students.lastName, adm: students.admissionNumber })
    .from(cbtAttempts).innerJoin(cbtExaminations, eq(cbtAttempts.examinationId, cbtExaminations.id)).innerJoin(students, eq(cbtAttempts.studentId, students.id))
    .where(and(eq(cbtExaminations.campusId, c.campusId), isNotNull(cbtAttempts.score), c.manager ? undefined : inArray(cbtExaminations.classArmId, arms)))
    .orderBy(desc(cbtAttempts.score)) : [];
  const exams = [...new Set(rows.map((r) => r.exam.id))].map((id) => rows.filter((r) => r.exam.id === id));
  return (
    <CampusShell slug={slug} campus={c.me.campus} role={c.me.role} active="cbt-analysis" pageLabel="Analyse CBT">
      {!exams.length && <div className="classic__panel"><p>No CBT results yet. They appear after LAN exam results are synced.</p></div>}
      {exams.map((list) => {
        const scores = list.map((r) => Number(r.score));
        const cls = c.pairs.find((p) => p.classArmId === list[0].exam.classArmId);
        return (
          <div className="classic__panel" key={list[0].exam.id}>
            <h2>{list[0].exam.title} {cls && `(${cls.className} ${cls.armName})`}</h2>
            <p>Sat: {scores.length} · Average: {(scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)} · Highest: {Math.max(...scores)} · Lowest: {Math.min(...scores)}</p>
            <table><thead><tr><th>#</th><th>Student</th><th>Admission no.</th><th>Score</th></tr></thead>
              <tbody>{list.map((r, i) => <tr key={r.adm}><td>{i + 1}</td><td>{r.last} {r.first}</td><td>{r.adm}</td><td>{Number(r.score)}</td></tr>)}</tbody></table>
          </div>
        );
      })}
    </CampusShell>
  );
}
