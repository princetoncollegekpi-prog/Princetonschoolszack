import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { loginAttempts } from "@/db/schema";

/** More than 10 tries in 15 minutes blocks the account. Fails open if the table is not migrated yet. */
export async function tooManyAttempts(key: string) {
  try {
    const stale = sql`${loginAttempts.windowStart} < now() - interval '15 minutes'`;
    const [row] = await db.insert(loginAttempts).values({ key }).onConflictDoUpdate({
      target: loginAttempts.key,
      set: { count: sql`case when ${stale} then 1 else ${loginAttempts.count} + 1 end`, windowStart: sql`case when ${stale} then now() else ${loginAttempts.windowStart} end` },
    }).returning({ count: loginAttempts.count });
    return row.count > 10;
  } catch { return false; }
}

export async function clearAttempts(key: string) {
  try { await db.delete(loginAttempts).where(eq(loginAttempts.key, key)); } catch {}
}
