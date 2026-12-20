import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { admissionEnquiries, auditLogs } from "@/db/schema";
import { getCampusBySlug } from "@/lib/default-campuses";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

const allowedStatuses = ["new", "reviewing", "interview_scheduled", "shortlisted", "approved", "rejected"] as const;
type Status = (typeof allowedStatuses)[number];

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const campusSlug = request.nextUrl.searchParams.get("campus") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[a-z0-9-]{2,80}$/.test(campusSlug)) return NextResponse.json({ error: "Invalid enquiry." }, { status: 400 });

  const identity = await getPortalIdentity({ campusSlug });
  if (!identity) return NextResponse.json({ error: "Please sign in with an authorised campus account." }, { status: 401 });
  if (identity.profile.forcePasswordChange) return NextResponse.json({ error: "Change your initial password before using school services." }, { status: 403 });
  if (identity.role !== "super_admin" && identity.role !== "head_of_campus" && identity.role !== "campus_admin") {
    return NextResponse.json({ error: "Your assigned role cannot manage admission enquiries." }, { status: 403 });
  }

  let body: { status?: unknown; internalNotes?: unknown; interviewAt?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Submit a valid update." }, { status: 400 });
  }

  const patch: Partial<typeof admissionEnquiries.$inferInsert> = { updatedAt: new Date() };
  const metadata: Record<string, unknown> = {};
  if (body.status !== undefined) {
    if (typeof body.status !== "string" || !allowedStatuses.includes(body.status as Status)) return NextResponse.json({ error: "Choose a valid enquiry status." }, { status: 422 });
    patch.status = body.status as Status;
    patch.reviewedBy = identity.profile.id;
    metadata.status = body.status;
  }
  if (body.internalNotes !== undefined) {
    if (typeof body.internalNotes !== "string" || body.internalNotes.length > 5000) return NextResponse.json({ error: "Internal notes are too long." }, { status: 422 });
    patch.internalNotes = body.internalNotes.trim();
    metadata.notesUpdated = true;
  }
  if (body.interviewAt !== undefined) {
    if (body.interviewAt === "" || body.interviewAt === null) patch.interviewAt = null;
    else if (typeof body.interviewAt === "string" && !Number.isNaN(Date.parse(body.interviewAt))) patch.interviewAt = new Date(body.interviewAt);
    else return NextResponse.json({ error: "Choose a valid interview date." }, { status: 422 });
    metadata.interviewScheduled = patch.interviewAt instanceof Date;
  }
  if (Object.keys(metadata).length === 0) return NextResponse.json({ error: "There is nothing to update." }, { status: 400 });

  const campus = identity.campus ?? await getCampusBySlug(campusSlug);
  if (!campus?.active) return NextResponse.json({ error: "Campus not found." }, { status: 404 });
  try {
    const [updated] = await db.transaction(async (tx) => {
      const [row] = await tx.update(admissionEnquiries)
        .set(patch)
        .where(and(eq(admissionEnquiries.id, id), eq(admissionEnquiries.campusId, campus.id)))
        .returning({ id: admissionEnquiries.id });
      if (!row) return [null];
      await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: campus.id, action: "admission_enquiry_updated", entityType: "admission_enquiry", entityId: id, metadata });
      return [row];
    });
    if (!updated) return NextResponse.json({ error: "Enquiry not found in this campus." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "The enquiry could not be updated." }, { status: 503 });
  }
}
