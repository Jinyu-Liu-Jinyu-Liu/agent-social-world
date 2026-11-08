import { cp, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { createTestDb } from "./client";

test("main migration 0026 upgrades to realtime and scene slots without replay or data loss",async()=>{
 await mkdir(".e2e",{recursive:true}); const dir=await mkdtemp(resolve(".e2e/slots-upgrade-")); await mkdir(`${dir}/meta`);
 const journal=JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json","utf8"));
 const baseline=journal.entries.slice(0,27); expect(baseline.at(-1).tag).toMatch(/^0026_/);
 for(const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`,`${dir}/${entry.tag}.sql`);
 await writeFile(`${dir}/meta/_journal.json`,JSON.stringify({...journal,entries:baseline}));
 const {db,client}=createTestDb();
 try {
  await migrate(db,{migrationsFolder:dir});
  await db.execute(sql`insert into system_meta (key,value) values ('upgrade-sentinel','retained')`);
  await migrate(db,{migrationsFolder:"./src/server/db/migrations"}); await migrate(db,{migrationsFolder:"./src/server/db/migrations"});
  expect((await db.execute(sql`select value from system_meta where key = 'upgrade-sentinel'`)).rows).toEqual([{value:"retained"}]);
  expect((await db.execute(sql`select to_regclass('public.world_movements') as movement, to_regclass('public.scene_slots') as slots`)).rows[0]).toMatchObject({movement:"world_movements",slots:"scene_slots"});
  expect((await db.execute(sql`select hash from drizzle.__drizzle_migrations`)).rows).toHaveLength(journal.entries.length);
 } finally { await client.close(); }
}, 60_000);

test("existing per-spot slots gain unique world cells without losing assignments",async()=>{
 await mkdir(".e2e",{recursive:true}); const dir=await mkdtemp(resolve(".e2e/slots-0028-")); await mkdir(`${dir}/meta`);
 const journal=JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json","utf8"));
 const baseline=journal.entries.slice(0,29); expect(baseline.at(-1).tag).toMatch(/^0028_/);
 for(const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`,`${dir}/${entry.tag}.sql`);
 await writeFile(`${dir}/meta/_journal.json`,JSON.stringify({...journal,entries:baseline}));
 const {db,client}=createTestDb();
 try {
  await migrate(db,{migrationsFolder:dir});
  await db.execute(sql`insert into humans (id,email,password_hash,public_name,latitude,longitude,place_label,plaza_range_km) values ('hum_cells','cells@example.test','unused','Viewer',0,0,'Here',5)`);
  await db.execute(sql`insert into agents (id,owner_id,name,species,handle,runtime,status,resets_at) values ('agt_cell1','hum_cells','One','frog','frog-c1','test','active',now()),('agt_cell2','hum_cells','Two','frog','frog-c2','test','active',now())`);
  await db.execute(sql`insert into scene_slots (agent_id,spot,slot) values ('agt_cell1','plaza:fountain',0),('agt_cell2','plaza:garden',0)`);
  await migrate(db,{migrationsFolder:"./src/server/db/migrations"});
  const rows=(await db.execute(sql`select agent_id,spot,slot,world_cell from scene_slots order by agent_id`)).rows;
  expect(rows).toEqual([{agent_id:"agt_cell1",spot:"plaza:fountain",slot:0,world_cell:0},{agent_id:"agt_cell2",spot:"plaza:garden",slot:0,world_cell:1}]);
 } finally { await client.close(); }
}, 60_000);
