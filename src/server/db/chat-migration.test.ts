import { expect, test } from "vitest";
import { cp, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import { createTestDb } from "./client";

test("chat tables migrate fresh and forward without changing existing data", async () => {
  await mkdir(".data", { recursive: true });
  const folder = await mkdtemp(resolve(".data/w104-migration-"));
  await mkdir(`${folder}/meta`);
  const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8"));
  const previous = journal.entries.slice(0, -1);
  for (const entry of previous) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`);
  await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: previous }));
  for (const forward of [false, true]) {
    const { db, client } = createTestDb();
    try {
      if (forward) {
        await migrate(db, { migrationsFolder: folder });
        await db.execute(sql`insert into humans (id,email,password_hash,public_name,latitude,longitude,place_label,plaza_range_km,energy_max) values ('h','h@example.test','x','H',0,0,'Here',5,7500)`);
      }
      await migrate(db, { migrationsFolder: "src/server/db/migrations" });
      await migrate(db, { migrationsFolder: "src/server/db/migrations" });
      const tables = await db.execute(sql`select table_name from information_schema.tables where table_schema='public' and table_name in ('chat_mutes','chat_reads') order by table_name`);
      expect(tables.rows.map(row => row.table_name)).toEqual(["chat_mutes", "chat_reads"]);
      if (forward) expect((await db.execute(sql`select energy_max from humans where id='h'`)).rows[0]).toMatchObject({ energy_max: 7500 });
    } finally { await client.close(); }
  }
});
