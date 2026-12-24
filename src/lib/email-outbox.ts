import { and, asc, eq, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { admissionEnquiries, campuses, emailOutbox } from "@/db/schema";

const resendApiKey = process.env.RESEND_API_KEY;
const resendFrom = process.env.RESEND_FROM_EMAIL;

export type QueuedEmail = {
  id: string;
  recipient: string;
  subject: string;
  textBody: string;
  htmlBody: string | null;
};

function retryDelayMs(attempt: number) {
  return Math.min(60 * 60 * 1000, 60 * 1000 * 2 ** Math.min(attempt, 6));
}

// Staff reply to the family; families reply to the campus inbox (the sender address has no mailbox).
async function replyAddress(job: { category: string; admissionEnquiryId: string | null }) {
  if (!job.admissionEnquiryId) return undefined;
  const [row] = await db
    .select({ family: admissionEnquiries.email, slug: campuses.slug, campusEmail: campuses.admissionsEmail })
    .from(admissionEnquiries)
    .innerJoin(campuses, eq(campuses.id, admissionEnquiries.campusId))
    .where(eq(admissionEnquiries.id, job.admissionEnquiryId))
    .limit(1);
  if (!row) return undefined;
  if (job.category !== "applicant_acknowledgement") return row.family;
  return row.campusEmail?.trim() || process.env[`${row.slug.toUpperCase()}_ADMISSIONS_EMAIL`]?.trim() || undefined;
}

async function deliver(email: QueuedEmail, replyTo?: string) {
  if (!resendApiKey || !resendFrom) return { configured: false as const };

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": email.id,
      },
      body: JSON.stringify({
        from: resendFrom,
        to: [email.recipient],
        subject: email.subject,
        ...(replyTo ? { reply_to: replyTo } : {}),
        text: email.textBody,
        ...(email.htmlBody ? { html: email.htmlBody } : {}),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });

    if (response.ok) {
      const body = (await response.json().catch(() => null)) as { id?: string } | null;
      return { configured: true as const, sent: true as const, messageId: body?.id ?? null };
    }
    const providerMessage = (await response.text()).slice(0, 420);
    return { configured: true as const, sent: false as const, error: `Resend ${response.status}: ${providerMessage}` };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Email provider request failed";
    return { configured: true as const, sent: false as const, error: message.slice(0, 420) };
  }
}

export async function processEmailOutbox(limit = 8) {
  if (!resendApiKey || !resendFrom) {
    const [pending] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(emailOutbox)
      .where(eq(emailOutbox.status, "pending"));
    return { configured: false, processed: 0, pending: pending?.count ?? 0, sent: 0, failed: 0 };
  }

  const now = new Date();
  const staleClaim = new Date(now.getTime() - 15 * 60 * 1000);
  const claimed = await db.transaction(async (tx) => {
    const candidates = await tx
      .select()
      .from(emailOutbox)
      .where(
        and(
          lt(emailOutbox.nextAttemptAt, now),
          or(
            eq(emailOutbox.status, "pending"),
            and(eq(emailOutbox.status, "sending"), lt(emailOutbox.updatedAt, staleClaim)),
          ),
        ),
      )
      .orderBy(asc(emailOutbox.nextAttemptAt))
      .limit(Math.max(1, Math.min(limit, 20)))
      .for("update", { skipLocked: true });

    const rows = [];
    for (const candidate of candidates) {
      const [row] = await tx
        .update(emailOutbox)
        .set({ status: "sending", attempts: sql`${emailOutbox.attempts} + 1`, updatedAt: now })
        .where(eq(emailOutbox.id, candidate.id))
        .returning();
      if (row) rows.push(row);
    }
    return rows;
  });

  const outcomes = await Promise.all(claimed.map(async (job) => {
    const attempt = job.attempts;
    const result = await deliver(job, await replyAddress(job).catch(() => undefined));
    if (result.configured && result.sent) {
      await db.update(emailOutbox).set({ status: "sent", providerMessageId: result.messageId, sentAt: new Date(), lastError: null, updatedAt: new Date() }).where(eq(emailOutbox.id, job.id));
      return "sent" as const;
    }

    const exhausted = attempt >= 8;
    await db
      .update(emailOutbox)
      .set({
        status: exhausted ? "failed" : "pending",
        lastError: result.configured ? result.error : "Resend is not configured; message remains queued",
        nextAttemptAt: exhausted ? job.nextAttemptAt : new Date(Date.now() + retryDelayMs(attempt)),
        updatedAt: new Date(),
      })
      .where(eq(emailOutbox.id, job.id));
    return exhausted ? "failed" as const : "pending" as const;
  }));
  const sent = outcomes.filter((outcome) => outcome === "sent").length;
  const failed = outcomes.filter((outcome) => outcome === "failed").length;

  const [pending] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(emailOutbox)
    .where(or(eq(emailOutbox.status, "pending"), eq(emailOutbox.status, "sending")));

  return { configured: true, processed: claimed.length, pending: pending?.count ?? 0, sent, failed };
}
