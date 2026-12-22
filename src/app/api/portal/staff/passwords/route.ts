import { sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { reveal } from "@/lib/password-vault";
import { getPortalIdentity } from "@/lib/portal-auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const me = await getPortalIdentity({ campusSlug: request.nextUrl.searchParams.get("campus") ?? "" });
  if (!me?.campus || me.profile.forcePasswordChange || !["super_admin", "head_of_campus", "campus_admin"].includes(me.role)) return NextResponse.json({ error: "Administrator access is required." }, { status: 403 });
  // Only the Super Admin sees heads' and admins' passwords.
  const seniors = me.role === "super_admin" ? sql`` : sql`and not exists (select 1 from campus_memberships m where m.profile_id = p.id and m.role in ('head_of_campus','campus_admin'))`;
  const { rows } = await db.execute(sql`select s.full_name as name, p.email, v.secret from staff s join profiles p on p.id = s.profile_id left join password_vault v on v.subject_id::text = p.auth_user_id::text where s.campus_id = ${me.campus.id} and p.system_role is distinct from 'super_admin' ${seniors} order by s.full_name`);
  await db.insert(auditLogs).values({ actorProfileId: me.profile.id, campusId: me.campus.id, action: "staff_passwords_viewed", entityType: "staff_access" });
  return NextResponse.json({ logins: (rows as { name: string; email: string; secret: string | null }[]).map(({ secret, ...r }) => ({ ...r, password: reveal(secret) })) }, { headers: { "Cache-Control": "no-store" } });
}
