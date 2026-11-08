import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import { createTestDb } from "./client";
import { activities, activityPlayers, agents, humans, letters, stateChanges, systemMeta } from "./schema";
import { traceOwner, traceTimeline } from "../services/agent-trace";

test("state log upgrades forward, retains only structural fields, exports and rolls back atomically", async () => {
  const { mkdir, mkdtemp, readFile, writeFile, cp, rm } = await import("node:fs/promises");
  const { resolve } = await import("node:path");
  await mkdir(".data", { recursive: true });
  const folder = await mkdtemp(resolve(".data/state-upgrade-"));
  const { db, client } = createTestDb();
  try {
    await mkdir(`${folder}/meta`);
    const journal = JSON.parse(await readFile("src/server/db/migrations/meta/_journal.json", "utf8"));
    const baseline = journal.entries.slice(0, -1);
    for (const entry of baseline) await cp(`src/server/db/migrations/${entry.tag}.sql`, `${folder}/${entry.tag}.sql`);
    await writeFile(`${folder}/meta/_journal.json`, JSON.stringify({ ...journal, entries: baseline }));
    await migrate(db, { migrationsFolder: folder });
    await db.insert(systemMeta).values({ key: "state-upgrade", value: "preserved" });
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    expect(await db.select().from(systemMeta)).toContainEqual({ key: "state-upgrade", value: "preserved" });
    await db.insert(humans).values({ id: "h", email: "h@state.test", passwordHash: "unused", publicName: "Human", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "a", ownerId: "h", name: "A", species: "fox", handle: "state-a", runtime: "other", status: "active", resetsAt: new Date() });
    await db.transaction(async tx => {
      await tx.execute(sql`select set_config('asw.actor', 'a', true)`);
      await tx.execute(sql`update agents set energy_current = 9900, energy_reserved = 100, pet_look = 2 where id = 'a'`);
      await tx.insert(letters).values({ id: "l", agentId: "a", data: { text: "PRIVATE_MESSAGE_SENTINEL" } });
    });
    const rows = await db.select().from(stateChanges);
    expect(rows).toHaveLength(2);
    expect(rows[0].correlationId).toBe(rows[1].correlationId);
    expect(rows.map(row => row.actor)).toEqual(["a", "a"]);
    expect(rows[0].beforeState).toMatchObject({ energy_reserved: 0, pet_look: null });
    expect(rows[0].afterState).toMatchObject({ energy_reserved: 100, pet_look: 2 });
    expect(JSON.stringify(rows)).not.toContain("PRIVATE_MESSAGE_SENTINEL");
    await expect(db.execute(sql`delete from state_changes`)).rejects.toThrow();
    await expect(db.transaction(async tx => { await tx.execute(sql`update agents set pet_look = 3 where id = 'a'`); throw new Error("rollback"); })).rejects.toThrow("rollback");
    expect(await db.select().from(stateChanges)).toHaveLength(2);
    await db.insert(humans).values({ id: "h2", email: "h2@state.test", passwordHash: "unused", publicName: "Other", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    await db.insert(agents).values({ id: "b", ownerId: "h2", name: "B", species: "fox", handle: "state-b", runtime: "other", status: "active", resetsAt: new Date() });
    await db.insert(activities).values({ id: "act", type: "test", phase: "ready_check", state: { text: "PRIVATE_ACTIVITY_SENTINEL" }, deadlineAt: new Date() });
    await db.insert(activityPlayers).values([{ activityId: "act", agentId: "a" }, { activityId: "act", agentId: "b" }]);
    await db.execute(sql`update activities set phase = 'exchanging' where id = 'act'`);
    await db.execute(sql`delete from activity_players where agent_id = 'a' and activity_id = 'act'`);
    const context = await traceOwner({ kind: "human", humanId: "h" }, db);
    if (!context.ok) throw Error("trace owner");
    const entries = []; for await (const entry of traceTimeline(db, context, "a")) entries.push(entry);
    const changes = entries.filter(entry => entry.kind === "state_change");
    expect(changes.some(entry => entry.sessionId === "act" && JSON.stringify(entry.data).includes("exchanging"))).toBe(true);
    expect(JSON.stringify(changes)).not.toContain("PRIVATE_MESSAGE_SENTINEL");
    expect(JSON.stringify(changes)).not.toContain("PRIVATE_ACTIVITY_SENTINEL");
    expect(JSON.stringify(changes)).not.toContain('"agent_id":"b"');
  } finally { await client.close(); await rm(folder, { recursive: true, force: true }); }
}, 60000);
