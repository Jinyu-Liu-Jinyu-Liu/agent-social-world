import { mkdir, mkdtemp, readFile, writeFile, cp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import { expect, test } from "vitest";
import { createTestDb } from "./client";

test("meeting shares migration preserves existing proposals and upgrades once", async () => {
 await mkdir(".data", { recursive: true });
 const folder = await mkdtemp(resolve(".data/w114-forward-"));
 const { db, client } = createTestDb();
 try {
  await mkdir(`${folder}/meta`);
  const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8"));
  const baseline = journal.entries.filter((entry: { idx: number }) => entry.idx <= 30);
  for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`);
  await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline }));
  await migrate(db, { migrationsFolder: folder });
  await db.execute(sql`insert into introduction_proposals (id, data) values ('int_upgrade', '{"marker":"preserved"}'::jsonb)`);
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  expect((await db.execute(sql`select data, shares from introduction_proposals where id = 'int_upgrade'`)).rows).toEqual([{ data: { marker: "preserved" }, shares: null }]);
  expect((await db.execute(sql`select hash from drizzle.__drizzle_migrations`)).rows).toHaveLength(journal.entries.length);
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
}, 30_000);
