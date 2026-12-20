import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const globalForDb = globalThis as typeof globalThis & {
  __princetonPostgresqlPool?: Pool;
  __princetonDrizzle?: NodePgDatabase;
};

function createDatabase() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required at runtime. Add it to the Vercel project environment variables.");
  }

  if (globalForDb.__princetonPostgresqlPool && globalForDb.__princetonDrizzle) {
    return {
      pool: globalForDb.__princetonPostgresqlPool,
      db: globalForDb.__princetonDrizzle,
    };
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    max: process.env.VERCEL ? 1 : undefined,
  });
  const db = drizzle(pool);

  // Preserve connections across Next.js hot reloads and route invocations in the same runtime.
  globalForDb.__princetonPostgresqlPool = pool;
  globalForDb.__princetonDrizzle = db;

  return { pool, db };
}

// Lazily initialize only when a route handler/server action actually queries the database.
// This keeps `next build` route-collection working even when deployment secrets are not
// present in the build environment.
export const pool = new Proxy({} as Pool, {
  get(_target, property, receiver) {
    const activePool = createDatabase().pool;
    const value = Reflect.get(activePool, property, receiver);
    return typeof value === "function" ? value.bind(activePool) : value;
  },
});

export const db = new Proxy({} as NodePgDatabase, {
  get(_target, property, receiver) {
    const activeDb = createDatabase().db;
    const value = Reflect.get(activeDb, property, receiver);
    return typeof value === "function" ? value.bind(activeDb) : value;
  },
});
