import { afterEach, expect, test, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../../../server/db/client";
import { GET } from "./route";

const fixture = vi.hoisted(() => ({ connection: null as unknown }));
vi.mock("../../../server/db/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../server/db/client")>();
  return { ...actual, getConnection: () => fixture.connection };
});
afterEach(() => vi.unstubAllEnvs());

test("reports the latest applied migration without connection details", async () => {
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("ASW_PUBLIC_ORIGIN", "https://public.example");
  vi.stubEnv("VERCEL_ENV", "");
  const { db, client } = createTestDb();
  fixture.connection = { db };
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    const response = await GET();
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body).toMatchObject({ ok: true, db: "pglite", dbOk: true, env: "local", publicOrigin: "https://public.example" });
    expect(body.latestMigration).toMatch(/^[a-f0-9]{64}$/);
  } finally { await client.close(); }
});

test("reports a missing production database as unavailable", async () => {
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("VERCEL_ENV", "preview");
  fixture.connection = { db: { execute: () => { throw new Error("secret"); } } };
  const response = await GET();
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ ok: false, db: "missing", dbOk: false, latestMigration: null });
});

test.each([
  ["postgresql://user:secret@ep-test-123-pooler.us-east-2.aws.neon.tech/db", "ep-test-123-pooler"],
  ["postgresql://user:secret@private.example/db", undefined],
  ["postgresql://user:secret@ep-test.us-east-2.aws.neon.tech.attacker.example/db", undefined],
  ["not a URL", undefined],
])("exposes only a recognized Neon endpoint for %s", async (databaseUrl, expected) => {
  vi.stubEnv("DATABASE_URL", databaseUrl);
  fixture.connection = { db: { execute: () => { throw new Error("secret"); } } };
  const body = await (await GET()).json();
  expect(body.dbHost).toBe(expected);
  expect(JSON.stringify(body)).not.toContain("secret");
});
