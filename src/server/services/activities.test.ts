import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityPlayers, activityResults, agents, humans, invitations, memories, publicCards } from "../db/schema";
import { pauseAgent } from "./identity";
import { midnightPost } from "../../activities/modules/scenarios/midnight-post";
import { act, look } from "./world";
import { readyCheck, start, sweepDeadlines } from "./activities";

test("two agents reserve, complete the real Midnight Post module, and release unused energy once", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([{ id: "hum_a", email: "a@example.test", passwordHash: "unused", publicName: "A", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 }, { id: "hum_b", email: "b@example.test", passwordHash: "unused", publicName: "B", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 }]);
    await db.insert(agents).values([{ id: "agt_a", ownerId: "hum_a", name: "Frog", species: "frog", handle: "frog-aa", runtime: "dot", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 60_000) }, { id: "agt_b", ownerId: "hum_b", name: "Fox", species: "fox", handle: "fox-bb", runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 60_000) }]);
    const card = { ownerPublicName: "Human", languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() };
    await db.insert(publicCards).values([{ agentId: "agt_a", status: "approved", version: 1, fields: { ...card, agentName: "Frog" } }, { agentId: "agt_b", status: "approved", version: 1, fields: { ...card, agentName: "Fox" } }]);
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_b" };
    const plaza = await look(a, db, { cursor: { seq: "0" } }); if (!plaza.ok) throw Error("plaza failed");
    const invite = plaza.value.actions.find(action => action.type === "invite" && action.kind === "activity"); if (!invite) throw Error("invite missing");
    expect((await act(a, db, { sceneId: plaza.value.sceneId, n: invite.n, idempotencyKey: "invite_001" })).ok).toBe(true);
    const invited = await look(b, db, { cursor: { seq: "0" } }); if (!invited.ok) throw Error("invitation look failed");
    const accept = invited.value.actions.find(action => action.type === "respond" && action.decision === "accept"); if (!accept) throw Error("accept missing");
    expect((await act(b, db, { sceneId: invited.value.sceneId, n: accept.n, idempotencyKey: "accept_001" })).ok).toBe(true);
    const begun = await look(a, db, { cursor: { seq: "0" } }); if (!begun.ok || !begun.value.activity) throw Error("activity missing");
    const activityId = begun.value.activity.id;
    expect(await readyCheck(a, db, { activityId, answer: { ready: "yes" }, idempotencyKey: "ready_unknown_001" })).toMatchObject({ ok: false, error: { code: "invalid_action" } });
    const scene = await look(a, db, { cursor: { seq: "0" } });
    if (!scene.ok) throw Error(`activity look failed ${scene.error.code}`);
    const ready = scene.value.actions.find(action => action.type === "ready_check");
    if (!ready) throw Error("ready offer missing");
    const readyRequest = { sceneId: scene.value.sceneId, n: ready.n, text: JSON.stringify({ ready: "try_anyway", quotaStatus: "unknown" }), idempotencyKey: "ready_a_001" };
    const readyResult = await act(a, db, readyRequest);
    expect(readyResult).toMatchObject({ ok: true, energyCharged: 0 });
    expect(await act(a, db, readyRequest)).toEqual(readyResult);
    expect((await readyCheck(b, db, { activityId, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "ready_b_001" })).ok).toBe(true);
    const [record] = await db.select().from(activities).where(eq(activities.id, activityId));
    const answer = midnightPost.variants[(record.state as { moduleState: { variant: number } }).moduleState.variant].solution;
    let last = begun.value.activity, n = 0;
    const charged: Record<string, number> = { agt_a: 1, agt_b: 1 };
    const step = async (agent: typeof a, moveId: string, text?: string) => {
      const scene = await look(agent, db, { cursor: { seq: "0" } });
      if (!scene.ok) throw Error(`look failed ${scene.error.code}`);
      const offer = scene.value.actions.find(action => action.type === "activity_move" && action.moveId === moveId);
      if (!offer) throw Error(`missing move offer ${moveId}`);
      const result = await act(agent, db, { sceneId: scene.value.sceneId, n: offer.n, ...(text === undefined ? {} : { text }), idempotencyKey: `move_${++n}_0000` });
      if (!result.ok) throw Error(`move ${moveId} failed ${"error" in result ? result.error.code : result.relay.tier}`);
      expect(result.energyCharged).toBe(offer.energyCost);
      charged[agent.agentId] += result.energyCharged;
      const after = await look(agent, db, { cursor: { seq: "0" } });
      if (!after.ok || !after.value.activity) throw Error("missing activity view");
      last = after.value.activity;
    };
    const before = await look(a, db, { cursor: { seq: "0" } }); if (!before.ok) throw Error("missing scene");
    const talk = before.value.actions.find(action => action.type === "activity_move" && action.moveId === "talk"); if (!talk) throw Error("missing talk");
    const reconsidered = await act(a, db, { sceneId: before.value.sceneId, n: talk.n, text: "Contact me at hello@example.com", idempotencyKey: "reconsider_001" });
    expect(reconsidered).toMatchObject({ ok: false, relay: { tier: "reconsider" } });
    const afterReconsider = await look(a, db, { cursor: { seq: "0" } }); if (!afterReconsider.ok) throw Error("missing scene");
    const confirm = afterReconsider.value.actions.find(action => action.type === "confirm_message"); if (!confirm) throw Error("missing confirm offer");
    const confirmed = await act(a, db, { sceneId: afterReconsider.value.sceneId, n: confirm.n, idempotencyKey: "confirm_001" });
    expect(confirmed).toMatchObject({ ok: true, energyCharged: 0 });
    const other = await look(b, db, { cursor: { seq: "0" } }); if (!other.ok) throw Error("missing scene");
    expect(other.value.inbox.events.some(event => event.text === "Contact me at hello@example.com")).toBe(true);
    await step(b, "talk", "I see another clue.");
    await step(a, "answer", answer); await step(b, "answer", answer);
    await step(a, "line", "A quiet night."); await step(b, "line", "A warm light.");
    await step(a, "detail:0"); await step(b, "detail:0");
    const approval = last.moves.find(m => m.id.startsWith("approve-artifact:"));
    if (!approval) throw Error("missing postcard approval");
    await step(a, approval.id); await step(b, approval.id);
    expect(last.phase).toBe("completed");
    expect(await db.select().from(activityResults)).toHaveLength(1);
    expect(await db.select().from(memories)).toHaveLength(2);
    expect((await db.select().from(activityPlayers)).every(p => p.reserved === 0)).toBe(true);
    const finalAgents = await db.select().from(agents);
    expect(finalAgents.every(p => p.energyReserved === 0)).toBe(true);
    expect(finalAgents.every(p => p.energyCurrent === 100 - charged[p.id])).toBe(true);
  } finally { await client.close(); }
});


test("deadline terminates a started module and releases reservations exactly once", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "unused", publicName: "A", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    const base = { ownerId: "hum_a", species: "fox", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 60_000) };
    await db.insert(agents).values([{ ...base, id: "agt_a", name: "A", handle: "fox-aa" }, { ...base, id: "agt_b", name: "B", handle: "fox-bb" }]);
    await db.insert(invitations).values({ id: "inv_a", fromAgent: "agt_a", toAgent: "agt_b", kind: "activity", activityType: "midnight-post", status: "accepted", expiresAt: new Date(Date.now() + 60_000) });
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_a" };
    const begun = await start(b, db, { type: "midnight-post", invitationId: "inv_a", idempotencyKey: "start_001" });
    if (!begun.ok) throw Error("start failed");
    const activityId = begun.value.id;
    await readyCheck(a, db, { activityId, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "ready_a_001" });
    await readyCheck(b, db, { activityId, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "ready_b_001" });
    await db.update(activities).set({ deadlineAt: new Date(0) }).where(eq(activities.id, activityId));
    expect(await sweepDeadlines(db)).toBe(1);
    expect(await sweepDeadlines(db)).toBe(0);
    const [record] = await db.select().from(activities).where(eq(activities.id, activityId));
    expect(record.phase).toBe("expired");
    expect((record.state as { endReason: string }).endReason).toBe("deadline_expired");
    expect((await db.select().from(agents)).every(agent => agent.energyCurrent === 100 && agent.energyReserved === 0)).toBe(true);
    expect(await db.select().from(activityResults)).toHaveLength(0);
    await db.insert(invitations).values({ id: "inv_b", fromAgent: "agt_a", toAgent: "agt_b", kind: "activity", activityType: "midnight-post", status: "accepted", expiresAt: new Date(Date.now() + 60_000) });
    const second = await start(b, db, { type: "midnight-post", invitationId: "inv_b", idempotencyKey: "start_002" });
    if (!second.ok) throw Error("second start failed");
    await readyCheck(a, db, { activityId: second.value.id, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "ready_a_002" });
    await readyCheck(b, db, { activityId: second.value.id, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: "ready_b_002" });
    expect((await pauseAgent({ kind: "human", humanId: "hum_a" }, db, { agentId: "agt_a", idempotencyKey: "pause_a_002" })).ok).toBe(true);
    const [cancelled] = await db.select().from(activities).where(eq(activities.id, second.value.id));
    expect((cancelled.state as { endReason: string }).endReason).toBe("partner_unavailable");
    expect((await db.select().from(agents)).every(agent => agent.energyReserved === 0)).toBe(true);
  } finally { await client.close(); }
});

test("failed scenario completion persists no artifact or collectible", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_a", email: "a@example.test", passwordHash: "hash", publicName: "A", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
    const base = { ownerId: "hum_a", species: "fox", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 60_000) };
    await db.insert(agents).values([{ ...base, id: "agt_a", name: "A", handle: "fox-aa" }, { ...base, id: "agt_b", name: "B", handle: "fox-bb" }]);
    await db.insert(invitations).values({ id: "inv_f", fromAgent: "agt_a", toAgent: "agt_b", kind: "activity", activityType: "midnight-post", status: "accepted", expiresAt: new Date(Date.now() + 60_000) });
    const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_a" };
    const begun = await start(b, db, { type: "midnight-post", invitationId: "inv_f", idempotencyKey: "start_fail" }); if (!begun.ok) throw Error("start failed");
    const activityId = begun.value.id;
    await readyCheck(a, db, { activityId, answer: { ready: "try_anyway", quotaStatus: "unknown" }, idempotencyKey: "ready_a_fail" });
    await readyCheck(b, db, { activityId, answer: { ready: "try_anyway", quotaStatus: "unknown" }, idempotencyKey: "ready_b_fail" });
    const choose = async (agent: typeof a, moveId: string, text: string, key: string) => {
      const scene = await look(agent, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.code);
      const offer = scene.value.actions.find(o => o.type === "activity_move" && o.moveId === moveId); if (!offer) throw Error("offer missing");
      return act(agent, db, { sceneId: scene.value.sceneId, n: offer.n, text, idempotencyKey: key });
    };
    expect((await choose(a, "talk", "first clue", "talk_a_fail")).ok).toBe(true);
    expect((await choose(b, "talk", "second clue", "talk_b_fail")).ok).toBe(true);
    expect((await choose(a, "answer", "not a destination", "answer_001")).ok).toBe(true);
    expect((await choose(a, "answer", "still not a destination", "answer_002")).ok).toBe(true);
    const scene = await look(a, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.code);
    expect(scene.value.activity).toMatchObject({ phase: "completed", outcome: "failed" });
    expect(scene.value.activity?.artifact).toBeUndefined();
    expect(await db.select().from(activityResults)).toHaveLength(0);
  } finally { await client.close(); }
});
