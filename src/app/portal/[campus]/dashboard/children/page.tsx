import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { ReportSheet, type Card } from "@/components/report-sheet";
import { WorkspaceShell } from "@/components/workspace-shell";
import { db } from "@/db";
import { academicSessions, academicTerms, attendanceRecords, guardians, reportCards, studentGuardians, students } from "@/db/schema";
import { ATTENDANCE_STATUSES, schoolToday, totals } from "@/lib/attendance";
import { getPortalIdentity } from "@/lib/portal-auth";
import { parentHomePath } from "@/lib/portal-routes";
import { getSiteContent } from "@/lib/site-content";

export const dynamic = "force-dynamic";

export default async function ParentChildrenPage({ params, searchParams }: { params: Promise<{ campus: string }>; searchParams: Promise<{ card?: string }> }) {
  const { campus: slug } = await params;
  const me = await getPortalIdentity({ campusSlug: slug, expectedRole: "parent" });
  if (!me?.campus) redirect(`/portal/${slug}/login?role=parent`);
  if (me.profile.forcePasswordChange) redirect(`/portal/change-password?campus=${encodeURIComponent(slug)}`);
  const campusId = me.campus.id;

  // Everything below is limited to pupils whose guardian record is linked to this account.
  const children = await db.selectDistinct({ id: students.id, firstName: students.firstName, lastName: students.lastName, admissionNumber: students.admissionNumber })
    .from(guardians).innerJoin(studentGuardians, eq(studentGuardians.guardianId, guardians.id)).innerJoin(students, eq(studentGuardians.studentId, students.id))
    .where(and(eq(guardians.profileId, me.profile.id), eq(students.campusId, campusId))).orderBy(asc(students.firstName));
  const ids = children.map((c) => c.id);
  const cards = ids.length ? await db.select().from(reportCards).where(and(inArray(reportCards.studentId, ids), eq(reportCards.approvalStatus, "published"))).orderBy(desc(reportCards.publishedAt)) : [];

  const today = schoolToday();
  const terms = await db.select({ name: academicTerms.name, session: academicSessions.name, startsOn: academicTerms.startsOn, endsOn: academicTerms.endsOn })
    .from(academicTerms).innerJoin(academicSessions, eq(academicTerms.sessionId, academicSessions.id)).where(eq(academicSessions.campusId, campusId));
  const records = ids.length ? await db.select({ studentId: attendanceRecords.studentId, date: attendanceRecords.attendanceDate, status: attendanceRecords.status })
    .from(attendanceRecords).where(inArray(attendanceRecords.studentId, ids)).orderBy(desc(attendanceRecords.attendanceDate)) : [];
  // The latest term that has started. Before term dates are set, all three share the session dates.
  const term = terms.filter((t) => t.startsOn <= today).sort((a, b) => b.startsOn.localeCompare(a.startsOn) || b.endsOn.localeCompare(a.endsOn))[0];
  const sharedDates = term && terms.filter((t) => t.startsOn === term.startsOn && t.endsOn === term.endsOn).length > 1;
  const period = !term ? "All records" : sharedDates ? term.session : `${term.session} ${term.name}`;

  const wanted = (await searchParams).card;
  const row = cards.find((r) => r.id === wanted);
  const data = row?.snapshot as Card["data"] | undefined;
  const { logoUrl } = await getSiteContent();

  return (
    <WorkspaceShell eyebrow={`${me.campus.division} division`} title={me.campus.name} navLabel="Parent workspace"
      nav={[{ key: "children", href: parentHomePath(slug), icon: "♧", label: "My children" }]} activeKey="children"
      footerNote="You can see your own children's records only." rootLabel="Parent portal" rootHref={parentHomePath(slug)} pageLabel="My children">
      <div className="workspace-content score-entry report-manager">
        <h1 className="no-print">Welcome, {me.profile.fullName}.</h1>
        {!children.length && <p>No pupil is linked to this account yet. Please contact the school office.</p>}
        {children.map((child) => {
          const mine = records.filter((r) => r.studentId === child.id && (!term || (r.date >= term.startsOn && r.date <= term.endsOn)));
          const sum = totals(mine);
          const missed = mine.filter((r) => r.status === "absent" || r.status === "late").slice(0, 10);
          const own = cards.filter((c) => c.studentId === child.id);
          return <section key={child.id} className="workspace-panel no-print" style={{ marginBottom: 14 }}>
            <h2>{child.firstName} {child.lastName} <small>{child.admissionNumber}</small></h2>
            <p><strong>Attendance, {period}:</strong> {mine.length ? ATTENDANCE_STATUSES.map((s) => `${s} ${sum[s]}`).join(" · ") : "nothing recorded yet"}</p>
            {missed.length > 0 && <p>Recently: {missed.map((r) => `${r.status} ${r.date}`).join(", ")}</p>}
            <p><strong>Report cards:</strong> {own.length ? own.map((c) => <a key={c.id} href={`?card=${c.id}`} aria-current={c.id === row?.id} style={{ marginRight: 12 }}>{(c.snapshot as Card["data"]).title}</a>) : "none published yet"}</p>
          </section>;
        })}
        {row && data && <>
          <PrintButton />
          <ReportSheet logoUrl={logoUrl} card={{ studentId: row.studentId, status: "published", stale: false, ratings: row.ratings, teacherComment: row.teacherComment, headComment: row.headComment ?? data.autoHead, headManual: row.headComment != null, data }} />
        </>}
      </div>
    </WorkspaceShell>
  );
}
