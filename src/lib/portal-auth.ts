import { cookies } from "next/headers";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { campusMemberships, campuses, profiles, type campusRoleEnum } from "@/db/schema";

export const ACCESS_COOKIE = "princeton_access_token";
export const REFRESH_COOKIE = "princeton_refresh_token";
export type CampusRole = (typeof campusRoleEnum.enumValues)[number];

export function supabaseAuthConfig() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && anonKey ? { url, anonKey } : null;
}

export async function getSupabaseUser(accessToken: string) {
  const config = supabaseAuthConfig();
  if (!config) return null;
  const response = await fetch(`${config.url}/auth/v1/user`, {
    headers: { apikey: config.anonKey, Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  if (!response?.ok) return null;
  return (await response.json().catch(() => null)) as { id: string; email?: string } | null;
}

export type PortalIdentity = {
  profile: typeof profiles.$inferSelect;
  campus: typeof campuses.$inferSelect | null;
  role: CampusRole | "super_admin";
  accessToken: string;
};

export async function getPortalIdentity(options: { campusSlug?: string; expectedRole?: CampusRole | "super_admin" } = {}): Promise<PortalIdentity | null> {
  const store = await cookies();
  const accessToken = store.get(ACCESS_COOKIE)?.value;
  if (!accessToken) return null;

  const authUser = await getSupabaseUser(accessToken);
  if (!authUser?.id) return null;

  const [profile] = await db
    .select()
    .from(profiles)
    .where(and(eq(profiles.authUserId, authUser.id), eq(profiles.active, true)))
    .limit(1);
  if (!profile) return null;

  if (profile.systemRole === "super_admin") {
    if (options.expectedRole && options.expectedRole !== "super_admin") return null;
    let campus: typeof campuses.$inferSelect | null = null;
    if (options.campusSlug) {
      const [selectedCampus] = await db.select().from(campuses).where(and(eq(campuses.slug, options.campusSlug), eq(campuses.active, true))).limit(1);
      if (!selectedCampus) return null;
      campus = selectedCampus;
    }
    return { profile, campus, role: "super_admin", accessToken };
  }

  if (!options.campusSlug || options.expectedRole === "super_admin") return null;
  const [campus] = await db.select().from(campuses).where(and(eq(campuses.slug, options.campusSlug), eq(campuses.active, true))).limit(1);
  if (!campus) return null;

  const membershipConditions = [eq(campusMemberships.profileId, profile.id), eq(campusMemberships.campusId, campus.id), eq(campusMemberships.active, true)];
  if (options.expectedRole) membershipConditions.push(eq(campusMemberships.role, options.expectedRole));
  const memberships = await db
    .select({ role: campusMemberships.role })
    .from(campusMemberships)
    .where(and(...membershipConditions));
  // A staff member who is also a parent opens the staff workspace unless the parent role is asked for.
  const membership = memberships.find((m) => m.role !== "parent") ?? memberships[0];
  if (!membership) return null;
  return { profile, campus, role: membership.role, accessToken };
}

export function isRole(value: unknown): value is CampusRole | "super_admin" {
  return value === "super_admin" || value === "head_of_campus" || value === "campus_admin" || value === "teacher" || value === "parent" || value === "student" || value === "staff";
}
