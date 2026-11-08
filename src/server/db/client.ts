import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { Pool, type Client } from "@neondatabase/serverless";
import { drizzle as pgliteDrizzle } from "drizzle-orm/pglite";
import { drizzle as neonDrizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";
import { DATABASE_TIMEOUTS, guardQueries, limitTransactions } from "./request-limits";

export function createTestDb() {
  const client = guardQueries(new PGlite());
  return { client, db: limitTransactions(pgliteDrizzle(client, { schema })) };
}

export function databaseKind(): "postgres" | "pglite" | "missing" {
  if (process.env.DATABASE_URL) return "postgres";
  return process.env.VERCEL_ENV || process.env.NODE_ENV === "production" ? "missing" : "pglite";
}

function createDb() {
  const kind = databaseKind();
  if (kind === "missing") throw new Error("DATABASE_URL is required in production and Vercel environments");
  if (kind === "postgres") {
    // Vercel recommends a short idle timeout for shared pools.
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, idleTimeoutMillis: 5000, connectionTimeoutMillis: 3000, query_timeout: 10_000, ...DATABASE_TIMEOUTS });
    pool.on("connect", (client: Client) => { guardQueries(client); });
    // The pool removes failed idle clients; handle the event without logging connection details.
    pool.on("error", () => console.error("Database pool idle client error; failed client removed."));
    return { kind, db: limitTransactions(neonDrizzle(pool, { schema })), close: () => pool.end() };
  }
  if (process.env.NODE_ENV !== "test") mkdirSync("./.data", { recursive: true });
  const client = guardQueries(new PGlite(process.env.NODE_ENV === "test" ? undefined : process.env.PGLITE_DATA_DIR ?? "./.data/pglite"));
  return { kind, db: limitTransactions(pgliteDrizzle(client, { schema })), close: () => client.close() };
}

const globalDb = globalThis as typeof globalThis & { aswDb?: ReturnType<typeof createDb> };
export function getConnection() { return globalDb.aswDb ??= createDb(); }
export type Db = ReturnType<typeof getConnection>["db"];
type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Keep transactions short; long-poll waits must use short queries outside transactions. */
export function withTransaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const connection = getConnection();
  return connection.db.transaction(fn);
}
