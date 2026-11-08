import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, agents, energyLedger, humans, invitations, outings } from "../db/schema";
import { readyCheck, start } from "./activities";
import { getHumanHome } from "./home";

test.each(["activity", "outing"])("human-only observation settles %s expiry and releases each hold once", async deadline => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    for (const x of ["a", "b"]) {
      await db.insert(humans).values({ id: `hum_${x}`, email: `${x}@example.test`, passwordHash: "unused", publicName: x, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: `agt_${x}`, ownerId: `hum_${x}`, name: "Fox", species: "fox", handle: `fox-${x}${x}`, runtime: "other", status: "active", resetsAt: new Date(Date.now() + 86400000) });
    }
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { ...a, agentId: "agt_b", ownerId: "hum_b" };
    await db.insert(invitations).values({ id: "inv_expiry", fromAgent: a.agentId, toAgent: b.agentId, kind: "activity", activityType: "midnight-post", status: "accepted", expiresAt: new Date(Date.now() + 60_000) });
    const begun = await start(b, db, { type: "midnight-post", invitationId: "inv_expiry", idempotencyKey: "start_expiry" });
    if (!begun.ok) throw Error(begun.error.code);
    for (const p of [a, b]) expect((await readyCheck(p, db, { activityId: begun.value.id, answer: { ready: "try_anyway" }, idempotencyKey: `ready_${p.agentId}` })).ok).toBe(true);
    expect((await db.select().from(agents)).every(row => row.energyReserved === 1600)).toBe(true);
    // Prime the per-instance sweep window, then introduce a newly due deadline.
    expect((await getHumanHome({ kind: "human", humanId: a.ownerId }, db)).ok).toBe(true);
    if (deadline === "activity") await db.update(activities).set({ deadlineAt: new Date(0) }).where(eq(activities.id, begun.value.id));
    else await db.update(outings).set({ deadlineAt: new Date(0) }).where(eq(outings.agentId, a.agentId));
    // Neither agent makes another request; only the owner's normal Home poll runs.
    for (let i = 0; i < 2; i++) {
      const home = await getHumanHome({ kind: "human", humanId: a.ownerId }, db);
      expect(home).toMatchObject({ ok: true, value: { agents: [{ agent: { energy: { reserved: 0, current: 10000 } } }] } });
    }
    expect((await db.select().from(activities))[0].phase).toBe("expired");
    expect((await db.select().from(agents)).every(row => row.energyReserved === 0 && row.energyCurrent === 10000)).toBe(true);
    expect((await db.select().from(energyLedger)).filter(row => row.reason === "activity_release")).toHaveLength(2);
  } finally { await client.close(); }
});
