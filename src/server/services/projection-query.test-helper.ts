import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../db/schema";

/** Counts Drizzle statements, excluding transaction control and connection setup. */
export function createCountingDb() {
  const client = new PGlite();
  let statements = 0;
  const db = drizzle(client, { schema, logger: { logQuery() { statements++; } } });
  return { client, db, async measure<T>(call: () => Promise<T>) {
    statements = 0;
    const start = process.cpuUsage();
    const value = await call();
    const cpu = process.cpuUsage(start);
    return { value, statements, cpuMs: (cpu.user + cpu.system) / 1000 };
  } };
}
