import { expect, test, vi } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityPlayers, agents, energyLedger, humans } from "../db/schema";
import type { Db } from "./types";

const interleave = vi.hoisted(() => ({ beforeLock: undefined as ((tx: Db) => Promise<void>) | undefined }));
vi.mock("./energy", async importOriginal => {
  const original = await importOriginal<typeof import("./energy")>();
  return { ...original, lockEnergyOwners: async (...args: Parameters<typeof original.lockEnergyOwners>) => {
    const hook = interleave.beforeLock;
    interleave.beforeLock = undefined;
    // Model a move committed after the settlement snapshot but before its owner lock.
    if (hook) await hook(args[0] as unknown as Db);
    return original.lockEnergyOwners(...args);
  } };
});
import { terminateActivity } from "./activities";

test("settlement releases the current hold when a move wins the race to the owner lock", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    for (const x of ["a", "b"]) {
      await db.insert(humans).values({ id: `hum_${x}`, email: `${x}@example.test`, passwordHash: "unused", publicName: x, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: `agt_${x}`, ownerId: `hum_${x}`, name: "Fox", species: "fox", handle: `fox-${x}${x}`, runtime: "other", status: "active", energyCurrent: 92, energyReserved: 8, resetsAt: new Date(Date.now() + 86400000) });
    }
    await db.insert(activities).values({ id: "act_race", type: "midnight-post", phase: "ready_check", state: { moduleState: null, summary: "Ready" }, deadlineAt: new Date(Date.now() + 60000) });
    await db.insert(activityPlayers).values(["a", "b"].map(x => ({ activityId: "act_race", agentId: `agt_${x}`, ready: "yes", reserved: 8 })));
    interleave.beforeLock = async tx => {
      await tx.update(agents).set({ energyReserved: 7 }).where(eq(agents.id, "agt_a"));
      await tx.update(activityPlayers).set({ reserved: 7 }).where(eq(activityPlayers.agentId, "agt_a"));
      await tx.insert(energyLedger).values({ id: "spent_race", agentId: "agt_a", delta: -1, reason: "activity_spend_reserved", ref: "act_race" });
    };
    expect(await terminateActivity(db, "act_race", "cancelled_by_participant")).toBe(true);
    expect(await terminateActivity(db, "act_race", "cancelled_by_participant")).toBe(false);
    const after = await db.select().from(agents).orderBy(agents.id);
    expect(after.map(a => [a.energyCurrent, a.energyReserved])).toEqual([[99, 0], [100, 0]]);
    const releases = (await db.select().from(energyLedger)).filter(r => r.reason === "activity_release");
    expect(releases.map(r => r.delta).sort()).toEqual([7, 8]);
    expect((await db.select().from(activityPlayers)).every(p => p.reserved === 0)).toBe(true);
  } finally { interleave.beforeLock = undefined; await client.close(); }
});
