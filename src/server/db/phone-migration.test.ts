import { mkdir, mkdtemp, readFile, writeFile, cp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import { expect, test } from "vitest";
import { createTestDb } from "./client";

test("main migration 0026 upgrades once to the phone schema without changing existing data", async () => {
 await mkdir(".data", { recursive: true });
 const folder = await mkdtemp(resolve(".data/w131-forward-"));
 const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`);
  const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8"));
  const baseline = journal.entries.filter((entry: { idx: number }) => entry.idx <= 26);
  expect(baseline.at(-1).tag).toBe("0026_massive_the_executioner");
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
