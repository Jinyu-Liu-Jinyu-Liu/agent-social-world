import { test, expect } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "./client";
import { systemMeta } from "./schema";

test("fresh database migrates through current journal with matching receipts", async () => {
 const { db, client } = createTestDb();
 try { await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); await db.insert(systemMeta).values({key: "test", value: "ok"}); expect(await db.select().from(systemMeta)).toEqual([{key: "test", value: "ok"}]); const { sql } = await import("drizzle-orm"); const { readMigrationFiles } = await import("drizzle-orm/migrator"); const expected = readMigrationFiles({ migrationsFolder: "./src/server/db/migrations" }); expect(expected.length).toBeGreaterThanOrEqual(10); expect((await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows.map(row => row.hash)).toEqual(expected.map(entry => entry.hash)); } finally { await client.close(); }
});

test("W60 upgrades production dreams 0004 through safety 0005, MCP 0006 and provider 0007 exactly once", async () => {
 const { mkdir, mkdtemp, readFile, writeFile, cp, rm } = await import("node:fs/promises");
 const { resolve } = await import("node:path");
 const { sql } = await import("drizzle-orm");
 await mkdir(".data", { recursive: true });
 const folder = await mkdtemp(resolve(".data/w60-upgrade-"));
 const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`);
  const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8"));
  const baseline = journal.entries.slice(0, 5);
  expect(baseline.at(-1).tag).toBe("0004_wakeful_lila_cheney");
  expect(journal.entries.slice(5, 8).map((entry: { tag: string }) => entry.tag)).toEqual(["0005_overjoyed_wallop", "0006_goofy_tana_nile", "0007_overconfident_masked_marvel"]);
  for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`);
  await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline }));
  await migrate(db, { migrationsFolder: folder });
  const before = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows;
  expect(before).toHaveLength(5);
  await db.insert(systemMeta).values({ key: "w60_production_sentinel", value: "preserved" });
  await db.execute(sql`insert into humans (id, email, password_hash, public_name, latitude, longitude, place_label, plaza_range_km) values ('hum_dream_upgrade', 'dream-upgrade@example.test', 'unused', 'Dream owner', 0, 0, 'Here', 5)`);
  await db.execute(sql`insert into agents (id, owner_id, name, species, handle, runtime, status, resets_at) values ('agt_dream_upgrade', 'hum_dream_upgrade', 'Fox', 'fox', 'fox-dream-upgrade', 'other', 'active', now())`);
  await db.execute(sql`insert into dreams (id, agent_id, data, scene_delivered_at) values ('dream_production_sentinel', 'agt_dream_upgrade', '{"text":"Historical imagined dream","factKind":"fiction"}'::jsonb, '2026-11-07T12:00:00Z')`);
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  expect(await db.select().from(systemMeta)).toContainEqual({ key: "w60_production_sentinel", value: "preserved" });
  const after = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows;
  expect(after.slice(0, 5)).toEqual(before);
  expect(after).toHaveLength(journal.entries.length);
  expect((await db.execute(sql`select data, scene_delivered_at::text as delivered from dreams where id = 'dream_production_sentinel'`)).rows).toEqual([{ data: { text: "Historical imagined dream", factKind: "fiction" }, delivered: "2026-11-07 12:00:00+00" }]);
  for (const table of ["oauth_clients", "oauth_consents", "oauth_grants", "oauth_codes", "oauth_access_tokens", "oauth_refresh_tokens", "oauth_identities", "oauth_pending", "oauth_states"]) {
   expect((await db.execute(sql`select to_regclass(${table}) as name`)).rows[0].name).toBe(table);
  }
  const columns = (await db.execute(sql`select table_name, column_name from information_schema.columns where (table_name = 'blocks' and column_name = 'scope') or (table_name = 'relay_checks' and column_name = 'reason_code') or (table_name = 'humans' and column_name = 'email_verified')`)).rows;
  expect(columns).toHaveLength(3);
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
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
 const { outings } = await import("./schema");
 const { sql } = await import("drizzle-orm");
 await mkdir(".data", { recursive: true });
 const folder = await mkdtemp(resolve(".data/w21b-upgrade-"));
 const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`);
  const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8"));
  const baseline = journal.entries.slice(0, 3);
  for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`);
  await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline }));
  await migrate(db, { migrationsFolder: folder });
  // Insert with the historical schema; current Drizzle columns include later migrations.
  await db.execute(sql`insert into humans (id, email, password_hash, public_name, latitude, longitude, place_label, plaza_range_km) values ('hum_upgrade', 'upgrade@example.test', 'unused', 'Upgrade', 0, 0, 'Here', 5)`);
  await db.execute(sql`insert into agents (id, owner_id, name, species, handle, runtime, status, resets_at) values ('agt_upgrade', 'hum_upgrade', 'Fox', 'fox', 'fox-upgrade', 'muse', 'active', now())`);
  await db.execute(sql`insert into outings (id, agent_id, started_at, deadline_at) values ('out_legacy', 'agt_upgrade', now(), now() + interval '10 minutes')`);
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  expect(await db.select().from(outings)).toMatchObject([{ id: "out_legacy", actionLimit: 32, actionCount: 0, purpose: "discover_and_collaborate", cohort: "unclassified", origin: "unknown" }]);
  expect((await db.execute(sql`select * from drizzle.__drizzle_migrations`)).rows).toHaveLength(journal.entries.length);
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
});


test("W57 upgrades 0007 through current migrations without replay", async () => {
 const { mkdir, mkdtemp, readFile, writeFile, cp, rm } = await import("node:fs/promises");
 const { resolve } = await import("node:path"); const { sql } = await import("drizzle-orm");
 await mkdir(".data", { recursive: true }); const folder = await mkdtemp(resolve(".data/w57-upgrade-")); const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`); const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8")); const baseline = journal.entries.slice(0, 8);
  expect(baseline.at(-1).tag).toBe("0007_overconfident_masked_marvel");
  for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`);
  await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline })); await migrate(db, { migrationsFolder: folder });
  const before = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows;
  await db.insert(systemMeta).values({ key: "w57_sentinel", value: "preserved" }); await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  const after = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows;
  expect(after.slice(0, 8)).toEqual(before); expect(after).toHaveLength(journal.entries.length); expect(await db.select().from(systemMeta)).toContainEqual({ key: "w57_sentinel", value: "preserved" });
  expect((await db.execute(sql`select to_regclass('activity_ratings') as name`)).rows[0].name).toBe("activity_ratings");
  expect((await db.execute(sql`select column_name from information_schema.columns where table_name = 'collectible_holders' and column_name = 'placement'`)).rows).toHaveLength(1);
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
});


test("solo migration upgrades 0009 without replay or losing existing data", async () => {
 const { mkdir, mkdtemp, readFile, writeFile, cp, rm } = await import("node:fs/promises"); const { resolve } = await import("node:path"); const { sql } = await import("drizzle-orm");
 await mkdir(".data", { recursive: true }); const folder = await mkdtemp(resolve(".data/solo-upgrade-")); const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`); const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8")); const baseline = journal.entries.slice(0, 10);
  expect(baseline.at(-1).tag).toBe("0009_steep_stone_men"); for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`);
  await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline })); await migrate(db, { migrationsFolder: folder });
  const before = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows; await db.insert(systemMeta).values({ key: "solo_sentinel", value: "preserved" });
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  const after = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows; expect(after.slice(0, 10)).toEqual(before); expect(after).toHaveLength(journal.entries.length); expect(await db.select().from(systemMeta)).toContainEqual({ key: "solo_sentinel", value: "preserved" });
  for (const name of ["solo_draws", "solo_sessions", "solo_draws_agent_date"]) expect((await db.execute(sql`select to_regclass(${name}) as name`)).rows[0].name).toBe(name);
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
});


test("live migration upgrades 0010 with triggers and preserved data", async () => {
 const { mkdir, mkdtemp, readFile, writeFile, cp, rm } = await import("node:fs/promises"); const { resolve } = await import("node:path"); const { sql } = await import("drizzle-orm");
 await mkdir(".data", { recursive: true }); const folder = await mkdtemp(resolve(".data/live-upgrade-")); const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`); const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8")); const baseline = journal.entries.slice(0, 11); expect(baseline.at(-1).tag).toBe("0010_bizarre_corsair");
  for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`); await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline }));
  await migrate(db, { migrationsFolder: folder }); const before = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows; await db.insert(systemMeta).values({ key: "live_sentinel", value: "preserved" });
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); const after = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows;
  expect(after.slice(0, 11)).toEqual(before); expect(after).toHaveLength(journal.entries.length); expect(await db.select().from(systemMeta)).toContainEqual({ key: "live_sentinel", value: "preserved" });
  await db.execute(sql`insert into humans (id, email, password_hash, public_name, latitude, longitude, place_label, plaza_range_km) values ('hum_live_upgrade', 'live-upgrade@example.test', 'unused', 'Owner', 0, 0, 'Here', 5)`); await db.execute(sql`update humans set public_name = 'Updated' where id = 'hum_live_upgrade'`);
  expect((await db.execute(sql`select version from live_versions where key = 'home:hum_live_upgrade:agent'`)).rows).toEqual([{ version: "1" }]);
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
});


test("activity card migration upgrades 0011 without replay or data loss", async () => {
 const { mkdir, mkdtemp, readFile, writeFile, cp, rm } = await import("node:fs/promises"); const { resolve } = await import("node:path"); const { sql } = await import("drizzle-orm");
 await mkdir(".data", { recursive: true }); const folder = await mkdtemp(resolve(".data/cards-upgrade-")); const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`); const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8")); const baseline = journal.entries.slice(0, 12); expect(baseline.at(-1).tag).toBe("0011_eminent_starjammers");
  for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`); await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline })); await migrate(db, { migrationsFolder: folder });
  const before = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows; await db.insert(systemMeta).values({ key: "cards_sentinel", value: "preserved" });
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); const after = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows;
  expect(after.slice(0, 12)).toEqual(before); expect(after).toHaveLength(journal.entries.length); expect(await db.select().from(systemMeta)).toContainEqual({ key: "cards_sentinel", value: "preserved" }); expect((await db.execute(sql`select to_regclass('activity_cards') as name`)).rows[0].name).toBe("activity_cards");
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
});


test("wake migration upgrades 0012 with receipts and existing data preserved", async () => {
 const { mkdir, mkdtemp, readFile, writeFile, cp, rm } = await import("node:fs/promises"); const { resolve } = await import("node:path"); const { sql } = await import("drizzle-orm");
 await mkdir(".data", { recursive: true }); const folder = await mkdtemp(resolve(".data/wake-upgrade-")); const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`); const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8")); const baseline = journal.entries.slice(0, 13); expect(baseline.at(-1).tag).toBe("0012_quiet_iron_monger");
  for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`); await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline })); await migrate(db, { migrationsFolder: folder });
  const before = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows; await db.insert(systemMeta).values({ key: "wake_sentinel", value: "preserved" });
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); const after = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows;
  expect(after.slice(0, 13)).toEqual(before); expect(after).toHaveLength(journal.entries.length); expect(await db.select().from(systemMeta)).toContainEqual({ key: "wake_sentinel", value: "preserved" });
  for (const name of ["wake_subscriptions", "wake_events", "wake_attempts"]) expect((await db.execute(sql`select to_regclass(${name}) as name`)).rows[0].name).toBe(name);
  expect((await db.execute(sql`select column_name from information_schema.columns where table_name = 'agents' and column_name = 'wake_allowed'`)).rows).toHaveLength(1);
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
});

test("home activities upgrade 0013 without replay or data loss", async () => {
 const { mkdir, mkdtemp, readFile, writeFile, cp, rm } = await import("node:fs/promises"); const { resolve } = await import("node:path"); const { sql } = await import("drizzle-orm");
 await mkdir(".data", { recursive: true }); const folder = await mkdtemp(resolve(".data/home-upgrade-")); const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`); const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8")); const baseline = journal.entries.slice(0, 14); expect(baseline.at(-1).tag).toBe("0013_tidy_fenris");
  for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`); await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline })); await migrate(db, { migrationsFolder: folder });
  const before = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows; await db.insert(systemMeta).values({ key: "home_sentinel", value: "preserved" });
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); const after = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows;
  expect(after.slice(0, 14)).toEqual(before); expect(after).toHaveLength(journal.entries.length); expect(await db.select().from(systemMeta)).toContainEqual({ key: "home_sentinel", value: "preserved" });
  for (const name of ["home_activity_completions", "home_activity_state"]) expect((await db.execute(sql`select to_regclass(${name}) as name`)).rows[0].name).toBe(name);
  expect((await db.execute(sql`select column_name from information_schema.columns where table_name = 'solo_sessions' and column_name = 'selection'`)).rows).toHaveLength(1);
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
});

test("adult attestation migration upgrades 0014 without replay or changing existing accounts", async () => {
 const { mkdir, mkdtemp, readFile, writeFile, cp, rm } = await import("node:fs/promises"); const { resolve } = await import("node:path"); const { sql } = await import("drizzle-orm");
 await mkdir(".data", { recursive: true }); const folder = await mkdtemp(resolve(".data/adult-upgrade-")); const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`); const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8")); const baseline = journal.entries.slice(0, 15); expect(baseline.at(-1).tag).toBe("0014_breezy_guardian"); expect(journal.entries[15].tag).toBe("0015_adult_attestation");
  for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`); await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline })); await migrate(db, { migrationsFolder: folder });
  await db.execute(sql`insert into humans (id, email, password_hash, public_name, latitude, longitude, place_label, plaza_range_km) values ('hum_adult_upgrade', 'adult-upgrade@example.test', 'unused', 'Existing', 0, 0, 'Here', 5)`);
  const before = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows;
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  const after = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows;
  expect(after.slice(0, 15)).toEqual(before); expect(after).toHaveLength(journal.entries.length);
  expect((await db.execute(sql`select public_name, adult_attested_at from humans where id = 'hum_adult_upgrade'`)).rows).toEqual([{ public_name: "Existing", adult_attested_at: null }]);
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
});


test("owner disclosure migration upgrades 0015 without changing adult attestations", async () => {
 const { mkdir, mkdtemp, readFile, writeFile, cp, rm } = await import("node:fs/promises"); const { resolve } = await import("node:path"); const { sql } = await import("drizzle-orm");
 await mkdir(".data", { recursive: true }); const folder = await mkdtemp(resolve(".data/disclosure-upgrade-")); const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`); const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8")); const baseline = journal.entries.slice(0, 16); expect(baseline.at(-1).tag).toBe("0015_adult_attestation"); expect(journal.entries[16].tag).toBe("0016_useful_banshee");
  for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`); await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline })); await migrate(db, { migrationsFolder: folder });
  await db.execute(sql`insert into humans (id, email, password_hash, public_name, latitude, longitude, place_label, plaza_range_km, adult_attested_at) values ('hum_disclosure_upgrade', 'disclosure-upgrade@example.test', 'unused', 'Existing', 0, 0, 'Here', 5, '2026-11-07T00:00:00Z')`);
  const before = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows;
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  const after = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows;
  expect(after.slice(0, 16)).toEqual(before); expect(after).toHaveLength(journal.entries.length);
  expect((await db.execute(sql`select adult_attested_at from humans where id = 'hum_disclosure_upgrade'`)).rows[0].adult_attested_at).toBeTruthy();
  expect((await db.execute(sql`select to_regclass('owner_disclosures') as name`)).rows[0].name).toBe("owner_disclosures");
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
});

test("spectator setting upgrades 0017 with existing consent and data preserved", async () => {
 const { mkdir, mkdtemp, readFile, writeFile, cp, rm } = await import("node:fs/promises"); const { resolve } = await import("node:path"); const { sql } = await import("drizzle-orm");
 await mkdir(".data", { recursive: true }); const folder = await mkdtemp(resolve(".data/spectator-upgrade-")); const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`); const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8")); const baseline = journal.entries.slice(0, 18); expect(baseline.at(-1).tag).toBe("0017_edit_card"); expect(journal.entries[18].tag).toBe("0018_orange_darwin");
  for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`); await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline })); await migrate(db, { migrationsFolder: folder });
  await db.execute(sql`insert into humans (id, email, password_hash, public_name, latitude, longitude, place_label, plaza_range_km, adult_attested_at) values ('hum_watch_upgrade', 'watch-upgrade@example.test', 'unused', 'Existing', 0, 0, 'Here', 5, '2026-11-07T00:00:00Z')`);
  const before = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows;
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" }); await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  const after = (await db.execute(sql`select hash from drizzle.__drizzle_migrations order by created_at`)).rows;
  expect(after.slice(0, 18)).toEqual(before); expect(after).toHaveLength(journal.entries.length);
  const [row] = (await db.execute(sql`select spectator_lines_allowed, adult_attested_at from humans where id = 'hum_watch_upgrade'`)).rows;
  expect(row.spectator_lines_allowed).toBe(true); expect(row.adult_attested_at).toBeTruthy();
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
});
