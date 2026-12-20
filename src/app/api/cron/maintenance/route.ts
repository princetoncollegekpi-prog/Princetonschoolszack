import { randomBytes, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { scheduledJobRuns } from "@/db/schema";
import { processEmailOutbox } from "@/lib/email-outbox";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function alertSuperAdmin(runKey: string, message: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  const recipient = process.env.SUPER_ADMIN_EMAIL;
  if (!apiKey || !from || !recipient) return false;
  const safeMessage = message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted database URL]").slice(0, 600);
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `maintenance-${runKey}` },
      body: JSON.stringify({ from, to: [recipient], subject: "Princeton Schools maintenance task failed", text: `Scheduled maintenance failed.\nRun: ${runKey}\n\n${safeMessage}\n\nCheck the deployment logs and scheduled job record.` }),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function authorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || !supplied) return false;
  const expectedBuffer = Buffer.from(secret);
  const suppliedBuffer = Buffer.from(supplied);
  return expectedBuffer.length === suppliedBuffer.length && timingSafeEqual(expectedBuffer, suppliedBuffer);
}

export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "Maintenance endpoint is not configured." }, { status: 503 });
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const startedAt = new Date();
  const schedule = request.headers.get("x-vercel-cron-schedule") ?? "manual";
  const runKey = `${startedAt.toISOString()}-${randomBytes(4).toString("hex")}`;
  try {
    await db.execute(sql`select 1`);
    const emailQueue = await processEmailOutbox(8);
    await db.insert(scheduledJobRuns).values({
      jobName: "maintenance",
      runKey,
      status: "success",
      details: { schedule, emailQueue },
      startedAt,
      finishedAt: new Date(),
    });
    return NextResponse.json({ ok: true, database: "reachable", schedule, emailQueue });
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 360) : "Unknown maintenance error";
    try {
      await db.insert(scheduledJobRuns).values({ jobName: "maintenance", runKey, status: "failed", details: { schedule, error: message }, startedAt, finishedAt: new Date() });
    } catch (logError) {
      console.error("Maintenance failed; run log could not be stored", logError);
    }
    console.error("Scheduled maintenance failed", error);
    const superAdminNotified = await alertSuperAdmin(runKey, message);
    return NextResponse.json({ ok: false, error: "Maintenance failed; inspect server logs.", superAdminNotified }, { status: 500 });
  }
}
