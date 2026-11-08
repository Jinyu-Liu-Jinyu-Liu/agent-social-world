import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { createTestDb } from "./client";

test("household visibility migration upgrades existing owners privately and runs once", async () => {
 await mkdir(".data", { recursive: true });
 const folder = await mkdtemp(resolve(".data/w168-forward-"));
 const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`);
  const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8"));
  const baseline = journal.entries.filter((entry: { idx: number }) => entry.idx <= 35);
  expect(baseline.at(-1).tag).toBe("0035_reflective_pestilence");
  for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`);
  await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline }));
  await migrate(db, { migrationsFolder: folder });
  await db.execute(sql`insert into humans (id, email, password_hash, public_name, latitude, longitude, place_label, plaza_range_km) values ('hum_forward', 'forward@example.test', 'unused', 'Owner', 0, 0, 'Town', 5)`);
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  expect((await db.execute(sql`select public_name, household_public from humans where id = 'hum_forward'`)).rows).toEqual([{ public_name: "Owner", household_public: false }]);
  expect((await db.execute(sql`select hash from drizzle.__drizzle_migrations`)).rows).toHaveLength(journal.entries.length);
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
}, 30000);
