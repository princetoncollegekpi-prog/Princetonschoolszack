/**
 * Single source of truth for portal route paths and redirect decisions.
 *
 * "central" is an internal label for school-wide administration. It is NOT a
 * campus. It must never be interpolated into a `/portal/<campus>/...` URL, which
 * is how `/portal/central/login` (a 404) used to be produced.
 */

export const PORTAL_HOME_PATH = "/portal";
export const SUPER_ADMIN_LOGIN_PATH = "/portal/super-admin/login";
export const SUPER_ADMIN_DASHBOARD_PATH = "/portal/super-admin/dashboard";
export const CHANGE_PASSWORD_PATH = "/portal/change-password";
export const CENTRAL_CHANGE_PASSWORD_PATH = `${CHANGE_PASSWORD_PATH}?central=1`;

/**
 * Slugs that collide with fixed routes under /portal or with the internal
 * "central" label. A campus can never use these slugs.
 */
export const RESERVED_CAMPUS_SLUGS: readonly string[] = [
  "central",
  "super-admin",
  "change-password",
  "forgot-password",
  "reset-password",
  "student",
];

const CAMPUS_SLUG_PATTERN = /^[a-z0-9-]{2,80}$/;

export function isReservedCampusSlug(value: string) {
  return RESERVED_CAMPUS_SLUGS.includes(value.toLowerCase());
}

/** Returns a usable campus slug, or undefined for anything malformed or reserved (e.g. "central"). */
export function parseCampusSlug(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  if (!CAMPUS_SLUG_PATTERN.test(value) || isReservedCampusSlug(value)) return undefined;
  return value;
}

export function campusLoginPath(slug: string) {
  return `/portal/${encodeURIComponent(slug)}/login`;
}

export function campusDashboardPath(slug: string) {
  return `/portal/${encodeURIComponent(slug)}/dashboard`;
}

export function parentHomePath(slug: string) {
  return `${campusDashboardPath(slug)}/children`;
}

export function campusChangePasswordPath(slug: string) {
  return `${CHANGE_PASSWORD_PATH}?campus=${encodeURIComponent(slug)}`;
}

/** Where the login API sends a user after a successful sign-in. */
export function postLoginRedirect(input: { role: string; campusSlug: string; forcePasswordChange: boolean }) {
  if (input.role === "super_admin") {
    return input.forcePasswordChange ? CENTRAL_CHANGE_PASSWORD_PATH : SUPER_ADMIN_DASHBOARD_PATH;
  }
  if (input.forcePasswordChange) return campusChangePasswordPath(input.campusSlug);
  return input.role === "parent" ? parentHomePath(input.campusSlug) : campusDashboardPath(input.campusSlug);
}

export type ChangePasswordDecision = { action: "redirect"; to: string } | { action: "render"; redirectTo: string };

/**
 * Decides what the change-password page does. Privileges come ONLY from the
 * authenticated identity (`isSuperAdmin`, `hasCampusAccess`); the `central` and
 * `campus` query parameters are hints about where to send the user and never
 * grant anything.
 */
export function decideChangePasswordRoute(input: {
  centralRequested: boolean;
  campus: string | undefined;
  isSuperAdmin: boolean;
  hasCampusAccess: boolean;
}): ChangePasswordDecision {
  if (input.isSuperAdmin) return { action: "render", redirectTo: SUPER_ADMIN_DASHBOARD_PATH };
  // Someone asked for the central flow but is not the Super Admin (or has no session): deny.
  if (input.centralRequested) return { action: "redirect", to: SUPER_ADMIN_LOGIN_PATH };
  if (input.campus) {
    return input.hasCampusAccess
      ? { action: "render", redirectTo: campusDashboardPath(input.campus) }
      : { action: "redirect", to: campusLoginPath(input.campus) };
  }
  return { action: "redirect", to: PORTAL_HOME_PATH };
}
