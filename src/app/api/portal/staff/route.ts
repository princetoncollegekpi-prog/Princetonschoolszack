import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { auditLogs, staff } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const managers = ["super_admin", "head_of_campus", "campus_admin"] as const;
const value = (input: unknown, max: number) => typeof input === "string" ? input.trim().slice(0, max) : "";
const validDate = (input: string) => !input || (/^\d{4}-\d{2}-\d{2}$/.test(input) && !Number.isNaN(Date.parse(`${input}T00:00:00.000Z`)));

async function authorize(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("campus") ?? "";
  const identity = await getPortalIdentity({ campusSlug: slug });
  if (!identity || identity.profile.forcePasswordChange || !identity.campus || !managers.includes(identity.role as (typeof managers)[number])) return null;
  return identity;
}

export async function GET(request: NextRequest) {
  const identity = await authorize(request);
  if (!identity) return NextResponse.json({ error: "Authorised campus administrator access is required." }, { status: 403 });
  const rows = await db.select({ id: staff.id, staffNumber: staff.staffNumber, fullName: staff.fullName, contactEmail: staff.contactEmail, contactPhone: staff.contactPhone, department: staff.department, designation: staff.designation, employmentDate: staff.employmentDate, active: staff.active, profileId: staff.profileId, photographUrl: staff.photographUrl })
    .from(staff).where(eq(staff.campusId, identity.campus!.id)).orderBy(asc(staff.fullName), asc(staff.staffNumber)).limit(1000);
  return NextResponse.json({ staff: rows });
}

export async function POST(request: NextRequest) {
  const identity = await authorize(request);
  if (!identity) return NextResponse.json({ error: "Authorised campus administrator access is required." }, { status: 403 });
  let body: { staff?: unknown; record?: unknown };
  try { if (Number(request.headers.get("content-length") ?? 0) > 5_500_000) return NextResponse.json({ error: "Staff import exceeds 5 MB." }, { status: 413 }); body = await request.json(); }
  catch { return NextResponse.json({ error: "Submit valid staff data." }, { status: 400 }); }
  const inputRows = Array.isArray(body.staff) ? body.staff : body.record && typeof body.record === "object" ? [body.record] : [];
  if (!inputRows.length || inputRows.length > 500) return NextResponse.json({ error: "Import or register between 1 and 500 staff records." }, { status: 422 });
  const rows = inputRows.map((input, index) => {
    const row = input && typeof input === "object" ? input as Record<string, unknown> : {};
    return { rowNumber: index + 2, staffNumber: value(row.staffNumber, 60).toUpperCase(), fullName: value(row.fullName, 180), contactEmail: value(row.contactEmail, 254).toLowerCase(), contactPhone: value(row.contactPhone, 40), department: value(row.department, 100), designation: value(row.designation, 100), employmentDate: value(row.employmentDate, 10) };
  });
  for (const row of rows) {
    if (!/^[A-Z0-9/-]{2,60}$/.test(row.staffNumber) || row.fullName.length < 2 || !/^\S+@\S+\.\S+$/.test(row.contactEmail) || row.contactPhone.length < 7 || !validDate(row.employmentDate)) {
      return NextResponse.json({ error: `CSV row ${row.rowNumber} needs a staff number, full name, valid email/phone, and a valid employment date. No records were imported.` }, { status: 422 });
    }
  }
  const seen = new Set<string>();
  const uniqueRows = rows.filter((row) => { if (seen.has(row.staffNumber)) return false; seen.add(row.staffNumber); return true; });
  const existing = await db.select({ staffNumber: staff.staffNumber }).from(staff).where(and(eq(staff.campusId, identity.campus!.id), inArray(staff.staffNumber, uniqueRows.map((row) => row.staffNumber))));
  const existingNumbers = new Set(existing.map((row) => row.staffNumber));
  const newRows = uniqueRows.filter((row) => !existingNumbers.has(row.staffNumber));
  const skipped = rows.length - newRows.length;
  if (!newRows.length) return NextResponse.json({ ok: true, created: 0, skipped, message: "All staff numbers already exist; no existing staff records were overwritten." });
  try {
    const created = await db.transaction(async (tx) => {
      const entries = newRows.map((row) => ({ id: randomUUID(), profileId: null, campusId: identity.campus!.id, staffNumber: row.staffNumber, fullName: row.fullName, contactEmail: row.contactEmail, contactPhone: row.contactPhone, department: row.department || null, designation: row.designation || null, employmentDate: row.employmentDate || null, active: true }));
      await tx.insert(staff).values(entries);
      await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: identity.campus!.id, action: "staff_directory_imported", entityType: "staff_import", metadata: { created: entries.length, skipped, staffNumbers: entries.map((entry) => entry.staffNumber) } });
      return entries.map(({ id, staffNumber, fullName }) => ({ id, staffNumber, fullName }));
    });
    return NextResponse.json({ ok: true, created: created.length, skipped, message: `${created.length} staff records created; ${skipped} duplicate staff numbers skipped. Auth accounts must be linked separately.` }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") return NextResponse.json({ error: "A duplicate staff number appeared during import. No batch records were changed." }, { status: 409 });
    console.error("Staff directory import failed", error);
    return NextResponse.json({ error: "Staff batch could not be committed." }, { status: 503 });
  }
}
