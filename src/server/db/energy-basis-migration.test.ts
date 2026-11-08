import { expect, test } from "vitest";
import { cp, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import { createTestDb } from "./client";

test("basis point upgrade preserves balances, holds, receipts and replay exactly once", async () => {
  await mkdir(".data", { recursive: true });
  const folder = await mkdtemp(resolve(".data/w105-migration-"));
  await mkdir(`${folder}/meta`);
  const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8"));
  const energyIndex = journal.entries.findIndex((entry: { tag: string }) => entry.tag.startsWith("0020_"));
  expect(energyIndex).toBeGreaterThan(0);
  const baseline = journal.entries.slice(0, energyIndex);
  for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`);
  await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline }));
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: folder });
    await db.execute(sql`insert into humans (id,email,password_hash,public_name,latitude,longitude,place_label,plaza_range_km,energy_max) values ('h','h@example.test','x','H',0,0,'Here',5,100)`);
    await db.execute(sql`insert into agents (id,owner_id,name,species,handle,runtime,status,energy_max,energy_current,energy_reserved,resets_at) values ('a','h','A','fox','fox-aa','other','active',100,65,8,now())`);
    await db.execute(sql`insert into activities (id,type,phase,state,deadline_at) values ('act_a','midnight-post','exchanging','{}',now())`);
    await db.execute(sql`insert into activity_players (activity_id,agent_id,reserved) values ('act_a','a',8)`);
    await db.execute(sql`insert into energy_ledger (id,agent_id,delta,reason,ref) values ('l','a',-3,'go','key')`);
    await db.execute(sql`insert into action_requests (actor_kind,actor_id,idempotency_key,request_hash,status,receipt) values ('agent','a','key','hash','completed','{"ok":true,"energyCharged":3,"energy":{"current":65,"max":100,"reserved":8}}')`);
    await migrate(db, { migrationsFolder: "src/server/db/migrations" });
    await migrate(db, { migrationsFolder: "src/server/db/migrations" });
    expect((await db.execute(sql`select energy_max,energy_current,energy_reserved from agents where id='a'`)).rows[0]).toMatchObject({ energy_max: 10000, energy_current: 6500, energy_reserved: 800 });
    expect((await db.execute(sql`select reserved,move_energy_cost from activity_players where agent_id='a'`)).rows[0]).toMatchObject({ reserved: 800, move_energy_cost: 100 });
    expect((await db.execute(sql`select energy_max from humans where id='h'`)).rows[0]).toMatchObject({ energy_max: 10000 });
    const [balance] = (await db.execute(sql`select energy_current, energy_reserved, energy_max from agents where id='a'`)).rows as { energy_current: number; energy_reserved: number; energy_max: number }[];
    expect(balance.energy_current + balance.energy_reserved).toBeLessThanOrEqual(balance.energy_max);
    expect((await db.execute(sql`select sum(reserved)::integer as held from activity_players where agent_id='a'`)).rows[0]).toMatchObject({ held: balance.energy_reserved });
    expect((await db.execute(sql`select delta from energy_ledger where id='l'`)).rows[0]).toMatchObject({ delta: -300 });
    expect((await db.execute(sql`select receipt from action_requests where actor_id='a'`)).rows[0]).toMatchObject({ receipt: { energyCharged: 300, energy: { current: 6500, max: 10000, reserved: 800 } } });
  } finally { await client.close(); }
});
