import { expect, test, vi } from "vitest";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { getConnection } from "./client";

vi.mock("drizzle-orm/neon-serverless", () => ({ drizzle: vi.fn(() => ({})) }));

test("idle pool errors are handled without secrets or network access and keep the connection usable", async () => {
  const globalDb = globalThis as typeof globalThis & { aswDb?: ReturnType<typeof getConnection> };
  const previous = globalDb.aswDb;
  delete globalDb.aswDb;
  vi.stubEnv("DATABASE_URL", "postgresql://user:secret@database.invalid/db");
  const connect = vi.spyOn(Pool.prototype, "connect").mockImplementation(() => { throw new Error("Network access is forbidden in this test"); });
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const connection = getConnection();
    const pool = vi.mocked(drizzle).mock.calls[0][0] as Pool;
    expect(pool).toBeInstanceOf(Pool);
    expect(pool.listenerCount("error")).toBe(1);
    for (let i = 0; i < 2; i++) {
      expect(() => pool.emit("error", new Error("postgresql://user:secret@database.invalid/db\nprivate detail"))).not.toThrow();
      expect(getConnection()).toBe(connection);
    }
    expect(log.mock.calls).toEqual([
      ["Database pool idle client error; failed client removed."],
      ["Database pool idle client error; failed client removed."],
    ]);
    expect(connect).not.toHaveBeenCalled();
    expect(pool.ending).toBe(false);
    await connection.close();
  } finally {
    if (previous) globalDb.aswDb = previous;
    else delete globalDb.aswDb;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  }
});
