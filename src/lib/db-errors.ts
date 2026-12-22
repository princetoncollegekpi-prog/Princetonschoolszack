/** Drizzle wraps the driver error, so the Postgres code can sit on `cause`. */
export function isDuplicate(error: unknown) {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}
