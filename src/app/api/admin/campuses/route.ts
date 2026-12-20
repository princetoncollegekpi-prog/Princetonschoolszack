import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, campuses } from "@/db/schema";
import { getPortalIdentity } from "@/lib/portal-auth";
import { isReservedCampusSlug } from "@/lib/portal-routes";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const validDivisions = ["nursery", "primary", "college"] as const;
function text(value: unknown, maximum: number) { return typeof value === "string" ? value.trim().slice(0, maximum) : ""; }

async function requireSuperAdmin() {
  const identity = await getPortalIdentity({ expectedRole: "super_admin" });
  if (!identity || identity.profile.forcePasswordChange) return null;
  return identity;
}

export async function GET() {
  const identity = await requireSuperAdmin();
  if (!identity) return NextResponse.json({ error: "Super Admin access is required." }, { status: 403 });
  const records = await db.select().from(campuses).orderBy(asc(campuses.name));
  return NextResponse.json({ campuses: records });
}

export async function POST(request: NextRequest) {
  const identity = await requireSuperAdmin();
  if (!identity) return NextResponse.json({ error: "Super Admin access is required." }, { status: 403 });
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Submit valid campus details." }, { status: 400 }); }
  const slug = text(body.slug, 80).toLowerCase();
  const name = text(body.name, 140);
  const division = body.division;
  const description = text(body.description, 1200);
  const address = text(body.address, 900);
  const admissionsEmail = text(body.admissionsEmail, 254).toLowerCase();
  const contactPhone = text(body.contactPhone, 40);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length < 2 || name.length < 2 || typeof division !== "string" || !validDivisions.includes(division as (typeof validDivisions)[number])) {
    return NextResponse.json({ error: "Enter a unique URL slug, campus name and valid school division." }, { status: 422 });
  }
  if (isReservedCampusSlug(slug)) return NextResponse.json({ error: "That URL slug is reserved for the portal. Choose a different campus slug." }, { status: 422 });
  if (admissionsEmail && !/^\S+@\S+\.\S+$/.test(admissionsEmail)) return NextResponse.json({ error: "Enter a valid campus admissions email address." }, { status: 422 });

  try {
    const created = await db.transaction(async (tx) => {
      const [campus] = await tx.insert(campuses).values({ slug, name, division: division as (typeof validDivisions)[number], description, address, admissionsEmail: admissionsEmail || null, contactPhone: contactPhone || null, active: true }).returning();
      await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: campus.id, action: "campus_created", entityType: "campus", entityId: campus.id, metadata: { slug, name, division } });
      return campus;
    });
    return NextResponse.json({ ok: true, campus: created }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") return NextResponse.json({ error: "That campus URL slug already exists." }, { status: 409 });
    return NextResponse.json({ error: "The campus could not be created." }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest) {
  const identity = await requireSuperAdmin();
  if (!identity) return NextResponse.json({ error: "Super Admin access is required." }, { status: 403 });
  let body: { id?: unknown; name?: unknown; division?: unknown; description?: unknown; address?: unknown; admissionsEmail?: unknown; contactPhone?: unknown; active?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Submit a valid campus update." }, { status: 400 }); }
  const id = text(body.id, 50);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Choose a valid campus." }, { status: 422 });
  const updates: Partial<typeof campuses.$inferInsert> = { updatedAt: new Date() };
  const audit: Record<string, unknown> = {};
  if (body.name !== undefined) { const name = text(body.name, 140); if (name.length < 2) return NextResponse.json({ error: "Campus name is required." }, { status: 422 }); updates.name = name; audit.name = name; }
  if (body.division !== undefined) { if (typeof body.division !== "string" || !validDivisions.includes(body.division as (typeof validDivisions)[number])) return NextResponse.json({ error: "Choose a valid division." }, { status: 422 }); updates.division = body.division as (typeof validDivisions)[number]; audit.division = body.division; }
  if (body.description !== undefined) { updates.description = text(body.description, 1200); audit.descriptionChanged = true; }
  if (body.address !== undefined) { updates.address = text(body.address, 900); audit.addressChanged = true; }
  if (body.admissionsEmail !== undefined) {
    const email = text(body.admissionsEmail, 254).toLowerCase();
    if (email && !/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: "Enter a valid campus admissions email address." }, { status: 422 });
    updates.admissionsEmail = email || null; audit.admissionsEmailUpdated = true;
  }
  if (body.contactPhone !== undefined) { updates.contactPhone = text(body.contactPhone, 40) || null; audit.contactPhoneUpdated = true; }
  if (body.active !== undefined) { if (typeof body.active !== "boolean") return NextResponse.json({ error: "Campus active status must be true or false." }, { status: 422 }); updates.active = body.active; audit.active = body.active; }
  if (!Object.keys(audit).length) return NextResponse.json({ error: "There is nothing to update." }, { status: 400 });

  try {
    const [updated] = await db.transaction(async (tx) => {
      const [campus] = await tx.update(campuses).set(updates).where(eq(campuses.id, id)).returning();
      if (!campus) return [null];
      await tx.insert(auditLogs).values({ actorProfileId: identity.profile.id, campusId: campus.id, action: "campus_updated", entityType: "campus", entityId: campus.id, metadata: audit });
      return [campus];
    });
    if (!updated) return NextResponse.json({ error: "Campus not found." }, { status: 404 });
    return NextResponse.json({ ok: true, campus: updated });
  } catch {
    return NextResponse.json({ error: "Campus settings could not be saved." }, { status: 503 });
  }
}
