import { afterEach, expect, test, vi } from "vitest";
import { sql } from "drizzle-orm";
import { createTestDb, databaseKind } from "./client";

afterEach(() => vi.unstubAllEnvs());

test("requires a URL in production or on Vercel", () => {
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("NODE_ENV", "production");
  expect(databaseKind()).toBe("missing");
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("VERCEL_ENV", "preview");
  expect(databaseKind()).toBe("missing");
  vi.stubEnv("VERCEL_ENV", "");
  expect(databaseKind()).toBe("pglite");
  vi.stubEnv("DATABASE_URL", "postgresql://example");
  expect(databaseKind()).toBe("postgres");
});

test("local transactions roll back failed writes", async () => {
  const { client, db } = createTestDb();
  try {
    await db.execute(sql`create table counter (value integer not null)`);
    await expect(db.transaction(async (tx) => {
      await tx.execute(sql`insert into counter values (1)`);
      throw new Error("rollback");
    })).rejects.toThrow("rollback");
    const result = await db.execute<{ value: number }>(sql`select value from counter`);
    expect(result.rows).toEqual([]);
  } finally { await client.close(); }
});
