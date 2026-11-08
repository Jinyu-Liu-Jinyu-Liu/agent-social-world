import { cp, mkdir, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { createTestDb } from "./client";

test("main migration 0030 upgrades once to the phone schema without changing existing data", async () => {
 await mkdir(".data", { recursive: true });
 const folder = await mkdtemp(resolve(".data/w131-forward-"));
 const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`);
  const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8"));
  const baseline = journal.entries.filter((entry: { idx: number }) => entry.idx <= 30);
  expect(baseline.at(-1).tag).toBe("0030_low_mad_thinker");
  for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`);
  await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline }));
  await migrate(db, { migrationsFolder: folder });
  await db.execute(sql`insert into humans (id, email, password_hash, public_name, latitude, longitude, place_label, plaza_range_km) values ('hum_upgrade', 'upgrade@example.test', 'unused', 'Owner', 0, 0, 'Town', 5)`);
  await db.execute(sql`insert into agents (id, owner_id, name, species, handle, runtime, status, resets_at) values ('agt_upgrade', 'hum_upgrade', 'Fox', 'fox', 'fox-upgrade', 'other', 'active', now())`);
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  expect((await db.execute(sql`select to_regclass('agent_phones') as phones, to_regclass('phone_invitations') as queue`)).rows).toEqual([{ phones: "agent_phones", queue: "phone_invitations" }]);
  expect((await db.execute(sql`select name from agents where id = 'agt_upgrade'`)).rows).toEqual([{ name: "Fox" }]);
  expect((await db.execute(sql`select hash from drizzle.__drizzle_migrations`)).rows).toHaveLength(journal.entries.length);
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
}, 30_000);

test("latest main upgrades to phone and encrypted push without replay or data loss", async () => {
  await mkdir(".e2e", { recursive: true });
  const directory = await mkdtemp(resolve(".e2e/phone-upgrade-")); await mkdir(`${directory}/meta`);
  const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8"));
  const baseline = journal.entries.slice(0, 31); expect(baseline.at(-1).tag).toMatch(/^0030_/);
  for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${directory}/${entry.tag}.sql`);
  await writeFile(`${directory}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline }));
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: directory });
    await db.execute(sql`insert into system_meta (key, value) values ('phone-upgrade-sentinel', 'retained')`);
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    expect((await db.execute(sql`select value from system_meta where key = 'phone-upgrade-sentinel'`)).rows).toEqual([{ value: "retained" }]);
    expect((await db.execute(sql`select to_regclass('public.scene_slots') as slots, to_regclass('public.agent_phones') as phones, to_regclass('public.phone_invitations') as invitations, to_regclass('public.web_push_subscriptions') as subscriptions, to_regclass('public.web_push_events') as events`)).rows[0]).toMatchObject({ slots: "scene_slots", phones: "agent_phones", invitations: "phone_invitations", subscriptions: "web_push_subscriptions", events: "web_push_events" });
    expect((await db.execute(sql`select hash from drizzle.__drizzle_migrations`)).rows).toHaveLength(journal.entries.length);
  } finally { await client.close(); }
}, 60_000);
