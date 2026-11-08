import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { createTestDb } from "./client";
import { agents, liveVersions } from "./schema";

test("upgrades the previous main database once and retains live movement triggers", async () => {
 await mkdir(".data", { recursive: true });
 const folder = await mkdtemp(resolve(".data/choreography-upgrade-"));
 const { db, client } = createTestDb();
 try {
  const migrations = "src/server/db/migrations";
  const journal = JSON.parse(await readFile(`${migrations}/meta/_journal.json`, "utf8")) as { entries: { tag: string }[] };
  const previous = journal.entries.slice(0, -1);
  await mkdir(`${folder}/meta`);
  for (const entry of previous) await cp(`${migrations}/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`);
  await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: previous }));
  await migrate(db, { migrationsFolder: folder });
  await db.execute(sql`insert into humans (id, email, password_hash, public_name, latitude, longitude, place_label, plaza_range_km) values ('hum_upgrade', 'upgrade@example.test', 'unused', 'Owner', 0, 0, 'Here', 5)`);
  await db.insert(agents).values({ id: "agt_upgrade", ownerId: "hum_upgrade", name: "Pet", species: "fox", handle: "fox-upgrade", runtime: "test", status: "active", resetsAt: new Date("2099-01-01") });
  await migrate(db, { migrationsFolder: migrations }); await migrate(db, { migrationsFolder: migrations });
  expect(await db.select().from(agents).where(eq(agents.id, "agt_upgrade"))).toHaveLength(1);
  expect((await db.execute(sql`select * from drizzle.__drizzle_migrations`)).rows).toHaveLength(journal.entries.length);
  const before = (await db.select().from(liveVersions).where(eq(liveVersions.key, "plaza")))[0]?.version ?? "0";
  await db.execute(sql`insert into world_movements(agent_id, started_at, ends_at, destination, path) values ('agt_upgrade', now(), now() + interval '1 second', '{}'::jsonb, '[]'::jsonb)`);
  const after = (await db.select().from(liveVersions).where(eq(liveVersions.key, "plaza")))[0]?.version ?? "0";
  expect(BigInt(after)).toBeGreaterThan(BigInt(before));
  expect((await db.execute(sql`select to_regclass('choreography_events') as name`)).rows[0].name).toBe("choreography_events");
 } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
}, 30000);
