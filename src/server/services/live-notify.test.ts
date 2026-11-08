import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { createTestDb } from "../db/client";
import { subscribeLive } from "./live-notify";

test("database notifications arrive after commit and never on rollback", async () => {
 const connection = createTestDb();
 try {
  await migrate(connection.db, { migrationsFolder: "./src/server/db/migrations" });
  const keys: string[] = [];
  const unsubscribe = await subscribeLive(connection, key => keys.push(key), () => {});
  await expect(connection.db.transaction(async tx => { await tx.execute(sql`select asw_live_bump('home:hum_rollback:agent')`); throw Error("rollback"); })).rejects.toThrow("rollback");
  expect(keys).toEqual([]);
  await connection.db.transaction(async tx => { await tx.execute(sql`select asw_live_bump('plaza')`); expect(keys).toEqual([]); });
  expect(keys).toEqual(["plaza"]);
  await unsubscribe();
  await connection.db.execute(sql`select asw_live_bump('plaza')`);
  expect(keys).toEqual(["plaza"]);
 } finally { await connection.client.close(); }
});
