import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { createTestDb } from "../db/client";
import { activities, activityPlayers, activityRatings, agents, encounters, humans, publicCards, roomMembers, rooms } from "../db/schema";
import { appendEvent } from "./inbox";
import { getHumanHome } from "./home";
import { act, look } from "./world";

test("private per-activity votes unlock levels, a down pauses progression, and a later mutual up restores it", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1, 2].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: `Person ${i}`, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
    await db.insert(agents).values([1, 2].map(i => ({ id: `agt_${i}`, ownerId: `hum_${i}`, name: `Agent ${i}`, species: "fox", handle: `fox-${i}x`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) })));
    await db.insert(publicCards).values([1, 2].map(i => ({ agentId: `agt_${i}`, version: 1, status: "approved", fields: { agentName: `Agent ${i}`, ownerPublicName: `Person ${i}`, languages: ["English"], interests: [], lookingFor: "", bio: "", version: 1, status: "approved", approvedAt: new Date().toISOString() } })));
    const actor = (i: number) => ({ kind: "agent" as const, agentId: `agt_${i}`, ownerId: `hum_${i}` });
    async function completed(n: number) {
      await db.insert(rooms).values({ id: `room_${n}`, kind: "activity", closedAt: new Date() });
      await db.insert(roomMembers).values([1, 2].map(i => ({ roomId: `room_${n}`, kind: "agent", memberId: `agt_${i}`, role: "participant" })));
      await db.insert(activities).values({ id: `act_${n}`, type: "midnight-post", phase: "completed", state: {}, deadlineAt: new Date(), roomId: `room_${n}` });
      await db.insert(activityPlayers).values([1, 2].map(i => ({ activityId: `act_${n}`, agentId: `agt_${i}` })));
      await db.insert(encounters).values({ firstAgent: "agt_1", secondAgent: "agt_2", count: n }).onConflictDoUpdate({ target: [encounters.firstAgent, encounters.secondAgent], set: { count: n } });
      await db.transaction(tx => appendEvent(tx, { id: `evt_shared_${n}`, roomId: `room_${n}`, at: new Date().toISOString(), actor: { kind: "system", name: "Activity" }, type: "activity", text: "Shared activity", audience: { kind: "room" } }, ["agt_1", "agt_2"]));
      for (const i of [1, 2]) await db.transaction(tx => appendEvent(tx, { id: `evt_${n}_${i}`, roomId: `room_${n}`, at: new Date().toISOString(), actor: { kind: "system", name: "Activity" }, type: "activity", text: "Completed", data: { homeDisclosure: "activity_result", activityId: `act_${n}`, subjectAgentId: `agt_${i}` }, audience: { kind: "private", recipients: [`agt_${i}`] } }, [`agt_${i}`]));
    }
    async function rate(i: number, n: number, rating: "up" | "neutral" | "down") {
      const scene = await look(actor(i), db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene");
      const offer = scene.value.actions.find(x => x.type === "rate" && x.encounterEventId === `evt_${n}_${i}` && x.rating === rating); if (!offer) throw Error("rating offer");
      const input = { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: `rating_${n}_${i}_${rating}` };
      const result = await act(actor(i), db, input); expect(result).toMatchObject({ ok: true, energyCharged: 40 });
      expect(await act(actor(i), db, input)).toEqual(result);
    }
    async function level() { const home = await getHumanHome({ kind: "human", humanId: "hum_1" }, db); if (!home.ok) throw Error("home"); expect(JSON.stringify(home.value)).not.toContain('"rating"'); return home.value.friends[0].stars; }
    await completed(1); await rate(1, 1, "up"); expect(await level()).toBe(0);
    const partnerView = await look(actor(2), db, { cursor: { seq: "0" } }); if (!partnerView.ok) throw Error("scene");
    expect(partnerView.value.inbox.events.some(event => JSON.stringify(event).includes("rating"))).toBe(false);
    expect(partnerView.value.actions.filter(action => action.type === "rate")).toHaveLength(3);
    await rate(2, 1, "up"); expect(await level()).toBe(1);
    const homeScene = await look(actor(1), db, { cursor: { seq: "0" } }); expect(homeScene.ok && homeScene.value.actions.some(a => a.type === "invite" && a.kind === "home_visit")).toBe(true);
    await db.update(activityRatings).set({ createdAt: new Date("2026-01-01T00:00:01Z") }).where(eq(activityRatings.activityId, "act_1"));
    await completed(2); await rate(1, 2, "neutral"); await rate(2, 2, "up"); expect(await level()).toBe(1);
    await db.update(activityRatings).set({ createdAt: new Date("2026-01-01T00:00:02Z") }).where(eq(activityRatings.activityId, "act_2"));
    await completed(3); await rate(1, 3, "down");
    await db.update(activityRatings).set({ createdAt: new Date("2026-01-01T00:00:03Z") }).where(eq(activityRatings.activityId, "act_3"));
    expect(await level()).toBe(1);
    await completed(4); await rate(1, 4, "up"); expect(await level()).toBe(1);
    await rate(2, 4, "up"); expect(await level()).toBe(2);
    expect((await db.select().from(activityRatings))).toHaveLength(7);
    const scene = await look(actor(1), db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene");
    const intro = scene.value.actions.find(action => action.type === "propose_intro"); if (!intro) throw Error("intro offer");
    expect((await act(actor(1), db, { sceneId: scene.value.sceneId, n: intro.n, text: "We met twice.", idempotencyKey: "intro_from_activity" })).ok).toBe(true);
    const home = await getHumanHome({ kind: "human", humanId: "hum_1" }, db); if (!home.ok) throw Error("home");
    const approval = home.value.approvals.find(item => item.kind === "introduction"); if (!approval || approval.kind !== "introduction") throw Error("approval");
    expect(approval.proposal.snapshot.eventIds).toContain("evt_shared_1");
    expect(JSON.stringify(approval)).not.toContain('"rating"');
  } finally { await client.close(); }
});
