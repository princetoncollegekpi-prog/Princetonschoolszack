import { randomInt } from "node:crypto";

/** Supabase Auth admin calls. Server only: these use the service-role key. */
function config() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url, headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" } } : null;
}

/** One-time staff password. It must be changed at first sign-in. */
export function generateTempPassword() {
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length: 12 }, () => letters[randomInt(letters.length)]).join("");
}

export const authAdminReady = () => config() !== null;

async function call(path: string, method: string, body?: unknown) {
  const c = config();
  if (!c) return null;
  return fetch(`${c.url}/auth/v1/admin/users${path}`, { method, headers: c.headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10_000) }).catch(() => null);
}

export async function createAuthUser(email: string, password: string) {
  const response = await call("", "POST", { email, password, email_confirm: true });
  return response?.ok ? ((await response.json()) as { id?: string }).id ?? null : null;
}

export async function setAuthPassword(id: string, password: string) {
  return !!(await call(`/${id}`, "PUT", { password }))?.ok;
}

export async function setAuthEmail(id: string, email: string) {
  return !!(await call(`/${id}`, "PUT", { email, email_confirm: true }))?.ok;
}

export async function deleteAuthUser(id: string) {
  await call(`/${id}`, "DELETE");
}
