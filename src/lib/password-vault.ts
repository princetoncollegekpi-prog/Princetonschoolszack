/** Encrypted, viewable copies of staff and student passwords. Keyed by auth user id (staff) or student id. */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";

const key = () => process.env.PASSWORD_VIEW_KEY ? createHash("sha256").update(process.env.PASSWORD_VIEW_KEY).digest() : null;

export async function remember(id: string, password: string) {
  const k = key();
  if (!k) return;
  try {
    const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", k, iv);
    const data = Buffer.concat([c.update(password, "utf8"), c.final()]);
    const secret = Buffer.concat([iv, c.getAuthTag(), data]).toString("base64");
    // Super Admin passwords are never kept.
    await db.execute(sql`insert into password_vault (subject_id, secret) select ${id}::uuid, ${secret} where not exists (select 1 from profiles where auth_user_id::text = ${id} and system_role = 'super_admin') on conflict (subject_id) do update set secret = excluded.secret, updated_at = now()`);
  } catch { console.error("Viewable password copy was not saved"); await db.execute(sql`delete from password_vault where subject_id = ${id}::uuid`).catch(() => undefined); }
}

export function reveal(secret: string | null | undefined) {
  const k = key();
  if (!k || !secret) return null;
  try {
    const raw = Buffer.from(secret, "base64"), d = createDecipheriv("aes-256-gcm", k, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
  } catch { return null; }
}
