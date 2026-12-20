import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { auditLogs, cbtAnswers, cbtAttempts, cbtExaminations, cbtExamQuestions, cbtSyncRecords, students } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function validSignature(payload: unknown, signature: unknown, secret: string) {
  if (typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(JSON.stringify(payload)).digest();
  const supplied = Buffer.from(signature, "hex");
  return supplied.length === expected.length && timingSafeEqual(expected, supplied);
}

export async function POST(request: NextRequest) {
  const identity = await getPortalIdentity({ expectedRole: "super_admin" });
  if (!identity || identity.profile.forcePasswordChange) return NextResponse.json({ error: "Sign in as Super Admin and change the initial password first." }, { status: 403 });
  const secret = process.env.LAN_SYNC_SECRET;
  if (!secret || secret.length < 32) return NextResponse.json({ error: "LAN_SYNC_SECRET is not configured." }, { status: 503 });

  let wrapper: { payload?: unknown; signature?: unknown };
  try {
    const length = Number(request.headers.get("content-length") ?? 0);
    if (length > 12_000_000) return NextResponse.json({ error: "Result bundle exceeds the upload limit." }, { status: 413 });
    wrapper = await request.json();
  } catch {
    return NextResponse.json({ error: "Submit a valid signed LAN result file." }, { status: 400 });
  }

  const payload = wrapper.payload as { format?: unknown; version?: unknown; bundleId?: unknown; campus?: { id?: unknown; slug?: unknown }; results?: unknown } | undefined;
  if (!payload || payload.format !== "princeton-lan-cbt-results" || payload.version !== 1 || typeof payload.bundleId !== "string" || !/^[0-9a-f-]{36}$/i.test(payload.bundleId) || !Array.isArray(payload.results) || payload.results.length > 500) {
    return NextResponse.json({ error: "Unsupported result bundle format." }, { status: 422 });
  }
  if (!validSignature(payload, wrapper.signature, secret)) return NextResponse.json({ error: "Result signature verification failed. No attempts were imported." }, { status: 401 });

  const summary = { imported: 0, duplicate: 0, conflict: 0, rejected: 0 };
  const issues: { attemptUid: string; reason: string }[] = [];
  for (const raw of payload.results) {
    const result = raw as { attemptUid?: unknown; examId?: unknown; studentId?: unknown; startedAt?: unknown; submittedAt?: unknown; score?: unknown; maxScore?: unknown; objectiveMax?: unknown; theoryMax?: unknown; theoryPending?: unknown; answers?: unknown };
    const attemptUid = typeof result.attemptUid === "string" ? result.attemptUid : "";
    const examId = typeof result.examId === "string" ? result.examId : "";
    const studentId = typeof result.studentId === "string" ? result.studentId : "";
    const startedAt = typeof result.startedAt === "string" ? new Date(result.startedAt) : null;
    const submittedAt = typeof result.submittedAt === "string" ? new Date(result.submittedAt) : null;
    const score = Number(result.score);
    const maxScore = Number(result.maxScore);
    if (!/^[0-9a-f-]{36}$/i.test(attemptUid) || !/^[0-9a-f-]{36}$/i.test(examId) || !/^[0-9a-f-]{36}$/i.test(studentId) || !startedAt || Number.isNaN(startedAt.getTime()) || !submittedAt || Number.isNaN(submittedAt.getTime()) || submittedAt < startedAt || !Number.isFinite(score) || score < 0 || !Number.isFinite(maxScore) || score > maxScore || !result.answers || typeof result.answers !== "object" || Array.isArray(result.answers)) {
      summary.rejected += 1; issues.push({ attemptUid, reason: "Invalid attempt fields." }); continue;
    }

    try {
      const outcome = await db.transaction(async (tx) => {
        const [existingUid] = await tx.select({ id: cbtAttempts.id }).from(cbtAttempts).where(eq(cbtAttempts.attemptUid, attemptUid)).limit(1);
        if (existingUid) return "duplicate" as const;
        const [exam] = await tx.select({ id: cbtExaminations.id, campusId: cbtExaminations.campusId, classArmId: cbtExaminations.classArmId }).from(cbtExaminations).where(eq(cbtExaminations.id, examId)).limit(1);
        const [student] = await tx.select({ id: students.id, campusId: students.campusId, classArmId: students.classArmId }).from(students).where(eq(students.id, studentId)).limit(1);
        if (!exam || !student || exam.campusId !== student.campusId || exam.campusId !== payload.campus?.id || exam.classArmId !== student.classArmId) return "rejected" as const;
        const [previousAttempt] = await tx.select({ id: cbtAttempts.id, attemptUid: cbtAttempts.attemptUid }).from(cbtAttempts).where(and(eq(cbtAttempts.examinationId, examId), eq(cbtAttempts.studentId, studentId))).limit(1);
        if (previousAttempt) return "conflict" as const;

        const answerRows: { questionId: string; answerPayload: unknown; flagged: boolean }[] = [];
        const answerMap = result.answers as Record<string, unknown>;
        for (const [questionId, rawAnswer] of Object.entries(answerMap)) {
          if (!/^[0-9a-f-]{36}$/i.test(questionId)) return "rejected" as const;
          const [assigned] = await tx.select({ questionId: cbtExamQuestions.questionId }).from(cbtExamQuestions).where(and(eq(cbtExamQuestions.examinationId, examId), eq(cbtExamQuestions.questionId, questionId))).limit(1);
          if (!assigned) return "rejected" as const;
          const answer = rawAnswer as { value?: unknown; flagged?: unknown };
          const value = typeof answer?.value === "string" ? answer.value.slice(0, 10000) : null;
          answerRows.push({ questionId, answerPayload: value, flagged: answer?.flagged === true });
        }

        const [attempt] = await tx.insert(cbtAttempts).values({ attemptUid, examinationId: examId, studentId, status: "synced", startedAt, submittedAt, score: score.toFixed(2), serverRevision: 1, lastSyncedAt: new Date() }).returning({ id: cbtAttempts.id });
        if (answerRows.length) await tx.insert(cbtAnswers).values(answerRows.map((answer) => ({ attemptId: attempt.id, questionId: answer.questionId, answerPayload: answer.answerPayload, flagged: answer.flagged, clientUpdatedAt: submittedAt, serverUpdatedAt: new Date() })));
        await tx.insert(cbtSyncRecords).values({ attemptId: attempt.id, clientSubmissionId: attemptUid, status: "synced", conflictDetails: {} });
        await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: exam.campusId, action: "lan_cbt_result_synced", entityType: "cbt_attempt", entityId: attempt.id, metadata: { attemptUid, examId, studentId, score, maxScore, theoryPending: result.theoryPending === true } });
        return "imported" as const;
      });
      summary[outcome] += 1;
      if (outcome === "rejected" || outcome === "conflict") issues.push({ attemptUid, reason: outcome === "conflict" ? "A different attempt already exists for this student and exam; it was not overwritten." : "Exam, student, class or answer mapping did not match this campus." });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") { summary.conflict += 1; issues.push({ attemptUid, reason: "A conflicting attempt already exists; existing results were not changed." }); }
      else { summary.rejected += 1; issues.push({ attemptUid, reason: "Attempt could not be stored." }); console.error("LAN CBT attempt import failed", error); }
    }
  }

  return NextResponse.json({ ok: summary.rejected === 0 && summary.conflict === 0, bundleId: payload.bundleId, summary, issues });
}
