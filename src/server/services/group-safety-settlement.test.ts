import { expect, test, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityPlayers, agents, energyLedger, humans } from "../db/schema";
import { blocks } from "../db/schema/home-extra";
const calls = vi.hoisted(() => ({ locked: [] as string[][] }));
vi.mock("./energy", async importOriginal => {
  const original = await importOriginal<typeof import("./energy")>();
  return { ...original, lockEnergyOwners: async (...args: Parameters<typeof original.lockEnergyOwners>) => { calls.locked.push([...args[1]]); return original.lockEnergyOwners(...args); } };
});
import { move, readyCheck, terminateActivity } from "./activities";

test("a blocked pair among four prevents readiness and moves; all holds release once", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    const players = ["a", "b", "c", "d"];
    for (const player of players) {
      await db.insert(humans).values({ id: `hum_${player}`, email: `${player}@example.test`, passwordHash: "unused", publicName: player, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: `agt_${player}`, ownerId: `hum_${player}`, name: "Fox", species: "fox", handle: `fox-${player}${player}`, runtime: "other", status: "active", energyCurrent: 92, energyReserved: 8, resetsAt: new Date(Date.now() + 86400000) });
    }
    await db.insert(activities).values({ id: "act_group", type: "midnight-post", phase: "ready_check", state: { moduleState: null, summary: "Ready" }, deadlineAt: new Date(Date.now() + 60000) });
    await db.insert(activityPlayers).values(players.map(player => ({ activityId: "act_group", agentId: `agt_${player}`, reserved: 8 })));
    await db.insert(blocks).values({ ownerId: "hum_c", targetAgentId: "agt_d" });
    const principal = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
    expect(await readyCheck(principal, db, { activityId: "act_group", answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "group_ready_001" }, true)).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await move(principal, db, { activityId: "act_group", moveId: "talk", idempotencyKey: "group_move_001" }, true)).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await terminateActivity(db, "act_group", "cancelled_by_participant")).toBe(true);
    expect(await terminateActivity(db, "act_group", "cancelled_by_participant")).toBe(false);
    expect((await db.select().from(agents)).every(agent => agent.energyCurrent === 100 && agent.energyReserved === 0)).toBe(true);
    expect((await db.select().from(activityPlayers)).every(player => player.reserved === 0)).toBe(true);
    expect((await db.select().from(energyLedger)).filter(entry => entry.reason === "activity_release").map(entry => entry.delta)).toEqual([8, 8, 8, 8]);
    expect(calls.locked.some(ids => ids.join(",") === "agt_a,agt_b,agt_c,agt_d")).toBe(true);
  } finally {
    await client.close();
  }
});
