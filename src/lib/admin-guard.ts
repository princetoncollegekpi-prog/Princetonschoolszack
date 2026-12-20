import { getPortalIdentity } from "@/lib/portal-auth";

/** Super Admin only, and only after the forced first-login password change is done. */
export async function requireSuperAdmin() {
  const identity = await getPortalIdentity({ expectedRole: "super_admin" });
  if (!identity || identity.profile.forcePasswordChange) return null;
  return identity;
}

export const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
export const isUuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
