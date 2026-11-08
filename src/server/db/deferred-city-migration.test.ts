import { copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import { createTestDb } from "./client";

const current = resolve("src/server/db/migrations");
test("deferred city migration is additive on fresh and existing databases", async () => {
  const journal = JSON.parse(await readFile(resolve(current, "meta/_journal.json"), "utf8")) as { entries: { tag: string }[] };
  const migrationIndex = journal.entries.findIndex(entry => entry.tag === "0032_w145_deferred_city");
  expect(migrationIndex).toBeGreaterThan(0);
  const previous = { ...journal, entries: journal.entries.slice(0, migrationIndex) };
  await mkdir(".e2e", { recursive: true });
  const folder = await mkdtemp(resolve(".e2e/w145-migration-"));
  await mkdir(resolve(folder, "meta"));
  await writeFile(resolve(folder, "meta/_journal.json"), JSON.stringify(previous));
  await Promise.all(previous.entries.map(entry => copyFile(resolve(current, `${entry.tag}.sql`), resolve(folder, `${entry.tag}.sql`))));
  const fresh = createTestDb(), forward = createTestDb();
  try {
    await migrate(fresh.db, { migrationsFolder: current });
    await migrate(forward.db, { migrationsFolder: folder });
    await forward.db.execute(sql`insert into humans (id, email, password_hash, public_name, latitude, longitude, place_label, plaza_range_km) values ('hum_existing', 'existing@example.test', 'unused', 'Existing', 36, -78.9, 'Durham', 5)`);
    await migrate(forward.db, { migrationsFolder: current });
    await migrate(forward.db, { migrationsFolder: current });
    const existing = await forward.db.execute<{ location_set: boolean; place_label: string }>(sql`select location_set, place_label from humans where id = 'hum_existing'`);
    expect(existing.rows).toEqual([{ location_set: true, place_label: "Durham" }]);
    for (const db of [fresh.db, forward.db]) {
      const columns = await db.execute<{ column_name: string }>(sql`select column_name from information_schema.columns where (table_name = 'humans' and column_name = 'location_set') or (table_name = 'owner_disclosures' and column_name = 'city_proposal') order by column_name`);
      expect(columns.rows.map(row => row.column_name)).toEqual(["city_proposal", "location_set"]);
    }
  } finally { await fresh.client.close(); await forward.client.close(); }
}, 60000);
