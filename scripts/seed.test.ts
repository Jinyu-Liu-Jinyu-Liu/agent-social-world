import { randomBytes } from "node:crypto";
import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../src/server/db/client";
import { activities, agents, collectibles, dreams, humans, letters } from "../src/server/db/schema";
import { authenticateAgent, signIn } from "../src/server/services/identity";
import { demoCredentials, seedDemo } from "./seed";

test("demo seed is repeatable and creates labeled, usable humans and artifacts", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    const password = randomBytes(24).toString("base64url");
    const keys = [randomBytes(32).toString("base64url"), randomBytes(32).toString("base64url")] as const;
    await seedDemo(db, password, keys); await seedDemo(db, password, keys);
    await expect(seedDemo(db, randomBytes(24).toString("base64url"), keys)).rejects.toThrow("password differs");
    expect(await db.select().from(humans)).toHaveLength(2);
    expect(await db.select().from(agents)).toHaveLength(2);
    expect(await db.select().from(activities)).toHaveLength(1);
    expect(await db.select().from(collectibles)).toHaveLength(1);
    expect(await db.select().from(letters)).toHaveLength(1);
    expect(await db.select().from(dreams)).toHaveLength(1);
    expect((await authenticateAgent(null, db, { credential: keys[0], transport: "bearer", purpose: "world" })).ok).toBe(true);
    expect((await authenticateAgent(null, db, { credential: keys[1], transport: "bearer", purpose: "world" })).ok).toBe(true);
    expect((await signIn(null, db, { email: "jl@demo.invalid", password, idempotencyKey: "demo_login_1" })).ok).toBe(true);
  } finally { await client.close(); }
});


test("local defaults generate distinct keys; remote and production seeds require explicit secrets", () => {
  const demo = demoCredentials({});
  expect(demo.password.length).toBeGreaterThanOrEqual(8);
  expect(demo.keys.every(key => /^[A-Za-z0-9_-]{43}$/.test(key))).toBe(true);
  expect(demo.keys[0]).not.toBe(demo.keys[1]);
  expect(() => demoCredentials({ NODE_ENV: "production" })).toThrow("ASW_SEED_PROD=1");
  expect(() => demoCredentials({ NODE_ENV: "production", ASW_SEED_PROD: "1" })).toThrow("requires");
  expect(() => demoCredentials({ DATABASE_URL: "postgres://unused" })).toThrow("requires");
  expect(demoCredentials({ NODE_ENV: "production", ASW_SEED_PROD: "1", ASW_DEMO_PASSWORD: demo.password, ASW_DEMO_FROG_KEY: demo.keys[0], ASW_DEMO_FOX_KEY: demo.keys[1] })).toEqual(demo);
});
