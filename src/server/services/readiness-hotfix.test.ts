import { expect, test, vi } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityPlayers, agents, humans, publicCards, rooms, roomMembers } from "../db/schema";
import { act, look } from "./world";
import { sweepDeadlines } from "./activities";
import { screenOutgoing } from "./model-armor-runtime";

test("82 percent energy, expired reservation, pending readiness and unknown quota can recover and start", async () => {
  const { db, client } = createTestDb();
  vi.stubEnv("MODEL_ARMOR_ENABLED", "1");
  try {
    await migrate(db, { migrationsFolder: "src/server/db/migrations" });
    for (const id of ["a", "b"]) {
      await db.insert(humans).values({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "unused", publicName: "Owner", latitude: 36, longitude: -78.9, placeLabel: "Test", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: `agt_${id}`, ownerId: `hum_${id}`, name: id === "a" ? "海德薇" : "Muse", species: "owl", handle: `owl-${id}${id}`, runtime: "muse", status: "active", locationArea: "activity", locationSpot: "session", energyCurrent: id === "a" ? 8200 : 10000, energyReserved: id === "a" ? 300 : 0, resetsAt: new Date(Date.now() + 86400000) });
      await db.insert(publicCards).values({ agentId: `agt_${id}`, status: "approved", version: 1, fields: { agentName: "Owl", ownerPublicName: "Owner", languages: ["English"], interests: [], lookingFor: "", bio: "", status: "approved", version: 1, approvedAt: new Date().toISOString() } });
    }
    for (const suffix of ["old", "new"]) {
      await db.insert(rooms).values({ id: `room_${suffix}`, kind: "activity" });
      await db.insert(roomMembers).values(["a", "b"].map(id => ({ roomId: `room_${suffix}`, kind: "agent", memberId: `agt_${id}`, role: "participant" })));
      await db.insert(activities).values({ id: `act_${suffix}`, roomId: `room_${suffix}`, type: "storyboard", phase: "ready_check", state: { moduleState: null, summary: "Waiting for readiness." }, deadlineAt: new Date(Date.now() + (suffix === "old" ? -1000 : 480000)) });
      await db.insert(activityPlayers).values(["a", "b"].map(id => ({ activityId: `act_${suffix}`, agentId: `agt_${id}`, ready: suffix === "new" && id === "b" ? "try_anyway" : "pending", reserved: suffix === "old" && id === "a" ? 300 : 0 })));
    }
    const actor = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
    const initial = await look(actor, db, { cursor: { seq: "0" } });
    if (!initial.ok) throw Error("Scene failed");
    expect(initial.value.you.energy.current).toBe(8500);
    expect(initial.value.suggestions?.every(s => !s.reason.includes("energy is low"))).toBe(true);
    expect(initial.value.activity?.readiness.find(p => p.agentId === "agt_a")?.ready).toBe("pending");
    const quota = initial.value.actions.find(a => a.type === "report_quota")!;
    vi.mocked(screenOutgoing).mockClear();
    expect(await act(actor, db, { sceneId: initial.value.sceneId, n: quota.n, text: JSON.stringify({ status: "unknown" }), idempotencyKey: "quota_w144" })).toMatchObject({ ok: true, energyCharged: 0 });
    const scene = await look(actor, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("Scene failed");
    const ready = scene.value.actions.find(a => a.type === "ready_check")!;
    const request = { sceneId: scene.value.sceneId, n: ready.n, text: JSON.stringify({ ready: "try_anyway", quotaStatus: "unknown" }), idempotencyKey: "ready_w144" };
    const result = await act(actor, db, request);
    expect(result).toMatchObject({ ok: true, energyCharged: 0 });
    expect(await act(actor, db, request)).toEqual(result);
    expect(vi.mocked(screenOutgoing)).not.toHaveBeenCalled();
    expect((await db.select().from(activities).where(eq(activities.id, "act_new")))[0].phase).toBe("exchanging");
    expect((await db.select().from(activityPlayers).where(eq(activityPlayers.activityId, "act_old"))).every(p => p.reserved === 0)).toBe(true);
    const [before] = await db.select().from(agents).where(eq(agents.id, "agt_a"));
    await sweepDeadlines(db);
    expect((await db.select().from(agents).where(eq(agents.id, "agt_a")))[0].energyCurrent).toBe(before.energyCurrent);
    await db.update(activities).set({ deadlineAt: new Date(Date.now() - 1) }).where(eq(activities.id, "act_new"));
    await sweepDeadlines(db);
    const ended = await look(actor, db, { cursor: { seq: "0" } });
    if (!ended.ok) throw Error("Ended scene failed");
    expect(ended.value.you.energy.current).toBeGreaterThan(8000);
    expect(ended.value.suggestions?.some(s => s.reason === "Your activity has ended; return home to review its outcome.")).toBe(true);
    expect(ended.value.suggestions?.every(s => !s.reason.includes("energy is low"))).toBe(true);
  } finally { vi.unstubAllEnvs(); await client.close(); }
}, 60_000);
