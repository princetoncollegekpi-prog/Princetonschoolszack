import { and, desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { ReportSheet, type Card } from "@/components/report-sheet";
import { StudentShell } from "@/components/student-shell";
import { db } from "@/db";
import { reportCards } from "@/db/schema";
import { getSiteContent } from "@/lib/site-content";
import { getStudentSession } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

export default async function StudentReportCardsPage({ searchParams }: { searchParams: Promise<{ card?: string }> }) {
  const session = await getStudentSession();
  if (!session) redirect("/portal");
  const { student } = session;
  // Only PUBLISHED cards belonging to the signed-in pupil are ever read.
  const rows = await db.select().from(reportCards).where(and(eq(reportCards.studentId, student.id), eq(reportCards.approvalStatus, "published"))).orderBy(desc(reportCards.publishedAt));
  const wanted = (await searchParams).card;
  const row = rows.find((r) => r.id === wanted) ?? rows[0];
  const data = row?.snapshot as Card["data"] | undefined;
  const { logoUrl } = await getSiteContent();
  return (
    <StudentShell campusName={student.campusName} division={student.campusSlug} pageLabel="Report cards" active="reports">
      <div className="workspace-content score-entry report-manager">
        <h1 className="no-print">Report cards</h1>
        {!row || !data ? <p>No report card has been published for you yet.</p> : <>
          <p className="no-print">{rows.map((r) => <a key={r.id} href={`?card=${r.id}`} aria-current={r.id === row.id}>{(r.snapshot as Card["data"]).title}{" "}</a>)}</p>
          <PrintButton />
          <ReportSheet logoUrl={logoUrl} card={{ studentId: student.id, status: "published", stale: false, ratings: row.ratings, teacherComment: row.teacherComment, headComment: row.headComment ?? data.autoHead, headManual: row.headComment != null, data }} />
        </>}
      </div>
    </StudentShell>
  );
}
