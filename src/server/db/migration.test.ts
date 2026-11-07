import { test, expect } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "./client";
import { systemMeta } from "./schema";

test("migration creates system_meta in an in-memory database", async () => {
 const { db, client } = createTestDb();
 try { await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); await db.insert(systemMeta).values({key: "test", value: "ok"}); expect(await db.select().from(systemMeta)).toEqual([{key: "test", value: "ok"}]); } finally { await client.close(); }
});
