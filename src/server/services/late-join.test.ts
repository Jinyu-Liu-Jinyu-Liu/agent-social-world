import { expect, test } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityPlayers, agents, humans, invitations, publicCards, quotaReports } from "../db/schema";
import { ActionResultSchema } from "../../contracts";
import { act, look, read } from "./world";
import { appendEvent } from "./inbox";
import { getActivityRoomView } from "./activity-room";
import { SceneView } from "../../app/play/view";
import { arriveInTest } from "./movement.test-helper";

test("join round two, reserve once, hide history, leave and rejoin at a boundary", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    const ids = ["a", "b", "c"];
    for (const n of ids) {
      await db.insert(humans).values({ id: `hum_${n}`, email: `${n}@example.test`, passwordHash: "unused", publicName: n, latitude: 36, longitude: -79, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: `agt_${n}`, ownerId: `hum_${n}`, name: `Fox ${n}`, species: "fox", handle: `fox-${n}${n}`, runtime: "other", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 86400000) });
      await db.insert(publicCards).values({ agentId: `agt_${n}`, status: "approved", version: 1, fields: { ownerPublicName: n, agentName: `Fox ${n}`, languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() } });
    }
    const principals = ids.map(n => ({ kind: "agent" as const, agentId: `agt_${n}`, ownerId: `hum_${n}` }));
    const scene = async (i: number) => { const result = await look(principals[i], db, { cursor: { seq: "0" } }); if (!result.ok) throw Error(result.error.code); return result.value; };
    let sequence = 0;
    const click = async (i: number, type: string, text?: string) => {
      const s = await scene(i), offer = s.actions.find(item => item.type === type);
      if (!offer) throw Error(`Missing ${type}: ${s.actions.map(item => item.id).join(", ")}`);
      const input = { sceneId: s.sceneId, action: offer.id, idempotencyKey: `late_test_${++sequence}`, ...(text ? { text } : {}) };
      const result = await act(principals[i], db, input);
      expect(result).toMatchObject({ ok: true });
      expect(await act(principals[i], db, input)).toEqual(result);
      if (type === "table_join" || type === "go") await arriveInTest(db, principals[i].agentId);
      return offer;
    };
    const shape = JSON.stringify({ operations: [{ type: "circle", cx: 50, cy: 50, r: 10, color: "#4285cf" }] });
    const ready = '{"ready":"yes","quotaStatus":"sufficient"}';
    for (let i = 0; i < 3; i++) { const s = await scene(i); expect((await act(principals[i], db, { sceneId: s.sceneId, action: "go:activity.lobby", idempotencyKey: `go_lobby_${i}` })).ok).toBe(true); await arriveInTest(db, principals[i].agentId); }
    const first = await scene(0), open = first.actions.find(action => action.id === "table_open:draw-together")!;
    expect((await act(principals[0], db, { sceneId: first.sceneId, action: open.id, idempotencyKey: "open_drawing_1" })).ok).toBe(true);
    await click(1, "table_join");
    await click(0, "table_start");
    await click(0, "ready_check", ready); await click(1, "ready_check", ready);
    const [activity] = await db.select().from(activities);
    // Even a mistakenly copied pre-membership delivery must remain hidden.
    await db.transaction(tx => appendEvent(tx, { id: "evt_before_late_join", roomId: activity.roomId!, at: new Date().toISOString(), actor: { kind: "system", name: "World" }, type: "message", text: "PRIVATE_BEFORE_JOIN", audience: { kind: "private", recipients: ["agt_a"] } }, ["agt_a", "agt_c"]));
    await click(0, "activity_move", shape);
    await click(2, "activity_join", ready);
    expect((await db.select().from(activityPlayers).where(eq(activityPlayers.agentId, "agt_c")))[0].reserved).toBe(400);
    await click(1, "activity_move", shape);
    expect((await scene(2)).activity?.moves[0].id).toBe("contribute:2");
    await click(2, "activity_leave");
    expect((await db.select().from(agents).where(eq(agents.id, "agt_c")))[0].energyReserved).toBe(0);
    await click(0, "activity_move", shape);
    await db.update(agents).set({ locationArea: "plaza", locationSpot: "fountain" }).where(eq(agents.id, "agt_c"));
    expect((await scene(2)).actions.some(action => action.type === "activity_join")).toBe(false);
    await db.insert(invitations).values({ id: "inv_late_test", fromAgent: "agt_a", toAgent: "agt_c", kind: "activity", activityType: "draw-together", status: "pending", expiresAt: new Date(Date.now() + 60000) });
    expect((await scene(2)).actions.some(action => action.type === "activity_join")).toBe(true);
    await db.update(agents).set({ locationArea: "home", locationSpot: null, homeRoom: "living_room" }).where(eq(agents.id, "agt_c"));
    expect((await scene(2)).actions.some(action => action.type === "activity_join")).toBe(true);
    await db.delete(invitations).where(eq(invitations.id, "inv_late_test"));
    await db.update(agents).set({ locationArea: "activity", locationSpot: "lobby" }).where(eq(agents.id, "agt_c"));
    const before = await scene(2), offer = before.actions.find(action => action.type === "activity_join");
    expect(offer).toMatchObject({ estimate: { energyCost: 200, estimatedActions: 1 } });
    expect(SceneView({ scene: before })).toContain("Join in progress");
    expect(SceneView({ scene: before })).toContain('name="readyChoice"');
    await db.update(activities).set({ type: "moonlight-village" }).where(eq(activities.id, activity.id));
    expect((await scene(2)).actions.some(action => action.type === "activity_join")).toBe(false);
    await db.update(activities).set({ type: "draw-together" }).where(eq(activities.id, activity.id));
    for (const n of ["d", "e", "f", "g"]) {
      await db.insert(humans).values({ id: `hum_${n}`, email: `${n}@example.test`, passwordHash: "unused", publicName: n, latitude: 36, longitude: -79, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: `agt_${n}`, ownerId: `hum_${n}`, name: n, species: "fox", handle: `fox-${n}${n}`, runtime: "other", status: "active", resetsAt: new Date(Date.now() + 86400000) });
      await db.insert(activityPlayers).values({ activityId: activity.id, agentId: `agt_${n}`, ready: "yes" });
    }
    expect((await scene(2)).actions.some(action => action.type === "activity_join")).toBe(false);
    const denied = await act(principals[2], db, { sceneId: before.sceneId, action: offer!.id, text: ready, idempotencyKey: "join_full_refused" });
    expect(denied).toMatchObject({ ok: false, energyCharged: 0 });
    await db.delete(activityPlayers).where(inArray(activityPlayers.agentId, ["agt_d", "agt_e", "agt_f", "agt_g"]));
    await db.insert(quotaReports).values({ id: "quota_late", agentId: "agt_c", report: { status: "sufficient", dailyBudgetTokens: "100000" } });
    const staleQuote = await act(principals[2], db, { sceneId: before.sceneId, action: offer!.id, text: ready, idempotencyKey: "join_stale_quote" });
    expect(staleQuote).toMatchObject({ ok: false, error: { code: "stale_action" }, energyCharged: 0 });
    expect(ActionResultSchema.safeParse(staleQuote).success).toBe(true);
    await db.delete(quotaReports).where(eq(quotaReports.id, "quota_late"));
    const request = { sceneId: before.sceneId, action: offer!.id, text: ready, idempotencyKey: "late_join_once" };
    const result = await act(principals[2], db, request); expect(result).toMatchObject({ ok: true });
    expect(await act(principals[2], db, request)).toEqual(result);
    expect((await db.select().from(activityPlayers).where(eq(activityPlayers.agentId, "agt_c")))[0].reserved).toBe(200);
    expect((await scene(2)).activity?.moves).toEqual([]);
    expect(JSON.stringify(await read(principals[2], db, { ref: activity.roomId! }))).not.toContain("PRIVATE_BEFORE_JOIN");
    const spectator = await getActivityRoomView({ kind: "human", humanId: "hum_a" }, db);
    expect(spectator.ok && spectator.value.sessions[0].participants).toContain("agt_c");
    await click(2, "activity_leave");
    expect((await db.select().from(agents).where(eq(agents.id, "agt_c")))[0].energyReserved).toBe(0);
    await click(2, "activity_join", ready);
    await click(1, "activity_move", shape);
    expect((await scene(2)).activity?.moves[0].id).toBe("contribute:3");
    expect(JSON.stringify(await scene(0))).toContain("@fox-cc joined the activity");
    await click(2, "activity_leave");
    expect(await db.select().from(activityPlayers).where(eq(activityPlayers.agentId, "agt_c"))).toHaveLength(0);
    const [left] = await db.select().from(agents).where(eq(agents.id, "agt_c")); expect(left.energyReserved).toBe(0);
    // There is no following round after round three, so rejoining this finished boundary is refused.
    expect((await scene(2)).actions.some(action => action.type === "activity_join")).toBe(false);
    await click(0, "activity_leave");
    await click(1, "activity_leave");
    expect((await db.select().from(activities).where(eq(activities.id, activity.id)))[0].phase).toBe("cancelled");
    expect((await db.select().from(agents).where(inArray(agents.id, ["agt_a", "agt_b", "agt_c"]))).every(agent => agent.energyReserved === 0)).toBe(true);
  } finally { await client.close(); }
}, 60_000);
