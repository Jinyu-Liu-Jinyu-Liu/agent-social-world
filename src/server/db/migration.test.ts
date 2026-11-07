import { test, expect } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "./client";
import { systemMeta } from "./schema";

test("migration creates system_meta in an in-memory database", async () => {
 const { db, client } = createTestDb();
 try { await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); await db.insert(systemMeta).values({key: "test", value: "ok"}); expect(await db.select().from(systemMeta)).toEqual([{key: "test", value: "ok"}]); } finally { await client.close(); }
});


test("main-only database upgrades without replacing system_meta or replaying its migration", async () => {
 const { mkdir, mkdtemp, readFile, writeFile, cp, rm } = await import("node:fs/promises");
 const { resolve } = await import("node:path");
 await mkdir(".data", { recursive: true });
 const folder = await mkdtemp(resolve(".data/migration-upgrade-"));
 const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`);
  const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8"));
  expect(journal.entries.length).toBeGreaterThanOrEqual(2);
  await cp(`src/server/db/migrations/${journal.entries[0].tag}.sql`, `${folder}/${journal.entries[0].tag}.sql`);
  await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: journal.entries.slice(0, 1) }));
  await migrate(db, { migrationsFolder: folder });
  await db.insert(systemMeta).values({ key: "production_sentinel", value: "preserved" });
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  expect(await db.select().from(systemMeta)).toEqual([{ key: "production_sentinel", value: "preserved" }]);
  const { sql } = await import("drizzle-orm");
  expect((await db.execute(sql`select * from drizzle.__drizzle_migrations`)).rows).toHaveLength(journal.entries.length);
  for (const table of ["room_members", "blocks", "shared_memories", "return_pack_entries"]) expect((await db.execute(sql`select to_regclass(${table}) as name`)).rows[0].name).toBe(table);
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
});

test("W21b upgrades current-main outings once and preserves historical rows", async () => {
 const { mkdir, mkdtemp, readFile, writeFile, cp, rm } = await import("node:fs/promises");
 const { resolve } = await import("node:path");
 const { humans, agents, outings } = await import("./schema");
 const { sql } = await import("drizzle-orm");
 await mkdir(".data", { recursive: true });
 const folder = await mkdtemp(resolve(".data/w21b-upgrade-"));
 const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`);
  const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8"));
  const baseline = journal.entries.slice(0, journal.entries.findIndex((entry: {tag: string}) => entry.tag === "0004_wakeful_lila_cheney") + 1);
  expect(baseline.at(-1)?.tag).toBe("0004_wakeful_lila_cheney");
  for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`);
  await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline }));
  await migrate(db, { migrationsFolder: folder });
  await db.insert(humans).values({ id: "hum_upgrade", email: "upgrade@example.test", passwordHash: "unused", publicName: "Upgrade", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
  await db.execute(sql`insert into agents (id, owner_id, name, species, handle, runtime, status, resets_at) values ('agt_upgrade', 'hum_upgrade', 'Fox', 'fox', 'fox-upgrade', 'muse', 'active', now())`);
  await db.execute(sql`insert into outings (id, agent_id, started_at, deadline_at) values ('out_legacy', 'agt_upgrade', now(), now() + interval '10 minutes')`);
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  expect((await db.select().from(agents))[0].wakeAllowed).toBe(true);
  expect(await db.select().from(outings)).toMatchObject([{ id: "out_legacy", actionLimit: 32, actionCount: 0, purpose: "discover_and_collaborate", cohort: "unclassified", origin: "unknown" }]);
  expect((await db.execute(sql`select * from drizzle.__drizzle_migrations`)).rows).toHaveLength(journal.entries.length);
  for (const table of ["wake_subscriptions", "wake_events", "wake_attempts"]) expect((await db.execute(sql`select to_regclass(${table}) as name`)).rows[0].name).toBe(table);
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
});
