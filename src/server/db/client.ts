import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as pgliteDrizzle } from "drizzle-orm/pglite";
import { drizzle as neonDrizzle } from "drizzle-orm/neon-http";
import { neon } from "@neondatabase/serverless";
import * as schema from "./schema";

export function createTestDb() { const client = new PGlite(); return { client, db: pgliteDrizzle(client, { schema }) }; }
function createDb() {
  const url = process.env.DATABASE_URL;
  if (url) return { kind: "postgres" as const, db: neonDrizzle(neon(url), { schema }) };
  if (process.env.NODE_ENV !== "test") mkdirSync("./.data", { recursive: true });
  return { kind: "pglite" as const, db: pgliteDrizzle(new PGlite(process.env.NODE_ENV === "test" ? undefined : "./.data/pglite"), { schema }) };
}
const globalDb = globalThis as typeof globalThis & { aswDb?: ReturnType<typeof createDb> };
export function getConnection() { return globalDb.aswDb ??= createDb(); }
