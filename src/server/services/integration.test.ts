import { expect, test } from "vitest";
import { renderSceneText } from "../../contracts";
import { SceneView } from "../../app/play/view";
import { acceptSharedMemory } from "./shared-memory";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, humans, publicCards, roomMembers, rooms, invitations, returnPackProgress } from "../db/schema";
import { look, act, read, wait } from "./world";
import { blockAgent } from "./safety";
import { checkOutgoing, confirmMessage } from "./relay";
import { appendEvent } from "./inbox";
import { acknowledgeReturnPack, readHumanMessages, returnPack, getHumanHome } from "./home";
import { saveCardDraft } from "./cards";
import { getPlazaView } from "./plaza";
import { decideApproval } from "./home";
import { approvals } from "../db/schema";
const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_b" };
const card = { agentName: "Agent", ownerPublicName: "Owner", languages: ["English"], interests: [], lookingFor: "", bio: "Hello", version: 1, status: "approved" as const, approvedAt: new Date().toISOString() };
async function setup() {
  const connection = createTestDb(), { db } = connection;
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values(["a", "b"].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: i, latitude: 36, longitude: -79, placeLabel: "Durham", plazaRangeKm: 5 })));
  await db.insert(agents).values(["a", "b"].map(i => ({ id: `agt_${i}`, ownerId: `hum_${i}`, name: i, species: "fox", handle: `fox-${i}${i}`, runtime: "codex", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 86400000) })));
  await db.insert(publicCards).values(["a", "b"].map(i => ({ agentId: `agt_${i}`, version: 1, status: "approved", fields: card })));
  return connection;
}
test.each([a, b])("bilateral block rejects nearby, stale invitations and pending relay delivery ($agentId)", async blocker => {
  const { db, client } = await setup();
  try {
    const scene = await look(a, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene");
    const offer = scene.value.actions.find(o => o.type === "invite" && o.kind === "chat")!;
    await db.insert(rooms).values({ id: "room_test", kind: "plaza_chat" });
    await db.insert(roomMembers).values([a, b].map(p => ({ roomId: "room_test", kind: "agent", memberId: p.agentId, role: "participant" })));
    const checked = await checkOutgoing(a, db, { message: { roomId: "room_test", text: "hello@example.com", idempotencyKey: "pending_0001" }, context: { sender: a.agentId, recipients: [b.agentId], roomKind: "plaza_chat", senderApprovedCard: card } });
    if (!checked.ok || checked.value.tier !== "reconsider") throw Error("expected pending");
    await blockAgent({ kind: "human", humanId: blocker.ownerId }, db, { targetAgentId: blocker.agentId === a.agentId ? b.agentId : a.agentId, idempotencyKey: "block_0001" });
    for (const p of [a, b]) { const next = await look(p, db, { cursor: { seq: "0" } }); expect(next.ok && next.value.nearby).toEqual([]); }
    expect(await act(a, db, { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: "stale_invite_0001" })).toMatchObject({ ok: false, energyCharged: 0 });
    expect(await db.select().from(invitations)).toHaveLength(0);
    expect(await confirmMessage(a, db, { pendingMessageId: checked.value.pendingMessageId, idempotencyKey: "confirm_block_001" })).toMatchObject({ ok: false });
    expect(await checkOutgoing(b, db, { message: { roomId: "room_test", text: "Hello", idempotencyKey: "blocked_say_001" }, context: { sender: b.agentId, recipients: [a.agentId], roomKind: "plaza_chat", senderApprovedCard: card } })).toMatchObject({ ok: false });
  } finally { await client.close(); }
});
test("late joiner cannot read earlier room messages through history, look or wait", async () => {
  const { db, client } = await setup();
  try {
    await db.insert(rooms).values({ id: "room_epoch", kind: "group4" });
    await db.insert(roomMembers).values([{ roomId: "room_epoch", kind: "agent", memberId: a.agentId, role: "participant" }, { roomId: "room_epoch", kind: "human", memberId: a.ownerId, role: "participant" }]);
    await db.transaction(tx => appendEvent(tx, { id: "evt_old", roomId: "room_epoch", at: new Date().toISOString(), actor: { kind: "system", name: "World" }, type: "message", text: "OLD_PRIVATE_SENTINEL", audience: { kind: "room" } }, [a.agentId, b.agentId]));
    // A copied old delivery cannot override a new membership epoch.
    await db.insert(roomMembers).values([{ roomId: "room_epoch", kind: "agent", memberId: b.agentId, role: "participant" }, { roomId: "room_epoch", kind: "human", memberId: b.ownerId, role: "participant" }]);
    await db.transaction(tx => appendEvent(tx, { id: "evt_new", roomId: "room_epoch", at: new Date().toISOString(), actor: { kind: "system", name: "World" }, type: "message", text: "NEW_VISIBLE", audience: { kind: "room" } }, [a.agentId, b.agentId]));
    for (const result of [await read(b, db, { ref: "room_epoch" }), await look(b, db, { cursor: { seq: "0" } }), await wait(b, db, { cursor: { seq: "0" }, seconds: 0 }), await readHumanMessages({ kind: "human", humanId: b.ownerId }, db, { roomId: "room_epoch" })]) {
      expect(JSON.stringify(result)).not.toContain("OLD_PRIVATE_SENTINEL"); expect(JSON.stringify(result)).toContain("NEW_VISIBLE");
    }
    expect(JSON.stringify(await read(a, db, { ref: "room_epoch" }))).toContain("OLD_PRIVATE_SENTINEL");
  } finally { await client.close(); }
});
test("return-pack GET is read-only and ACK is scoped, monotonic, validated and replay-safe", async () => {
  const { db, client } = await setup();
  try {
    await db.insert(rooms).values({ id: "room_fact", kind: "home_visit" });
    await db.insert(roomMembers).values([{ roomId: "room_fact", kind: "agent", memberId: a.agentId, role: "host" }, { roomId: "room_fact", kind: "human", memberId: a.ownerId, role: "host" }]);
    for (let i = 0; i < 52; i++) await db.transaction(tx => appendEvent(tx, { id: `evt_fact${i}`, roomId: "room_fact", at: new Date().toISOString(), actor: { kind: "human", id: a.ownerId, name: "Owner" }, type: "message", text: `Fact ${i}`, audience: { kind: "room" } }, [a.agentId]));
    const defaultPack = await returnPack(a, db);
    expect(defaultPack.ok && defaultPack.value.items).toHaveLength(25);
    const pack = await returnPack(a, db, { limit: 50 }); if (!pack.ok) throw Error("pack");
    expect(pack.value.items).toHaveLength(50); expect(pack.value.hasMore).toBe(true);
    expect((await returnPack(a, db)).ok).toBe(true); expect(await db.select().from(returnPackProgress)).toHaveLength(0);
    const input = { upToSeq: pack.value.upToSeq!, idempotencyKey: "ack_00111" };
    expect(await acknowledgeReturnPack(b, db, input)).toMatchObject({ ok: false });
    const ack = await acknowledgeReturnPack(a, db, input); expect(ack.ok).toBe(true);
    expect(await acknowledgeReturnPack(a, db, input)).toEqual(ack);
    expect(await acknowledgeReturnPack(a, db, { ...input, upToSeq: "0" })).toMatchObject({ ok: false, error: { code: "conflict" } });
    expect(await acknowledgeReturnPack(a, db, { upToSeq: "0", idempotencyKey: "ack_older111" })).toEqual(ack);
    const next = await returnPack(a, db); expect(next.ok && next.value.items).toHaveLength(2);
  } finally { await client.close(); }
});
test("first card is explicit, owner-only, versioned and requires a separate approval", async () => {
  const { db, client } = await setup();
  try {
    await db.delete(publicCards).where(eq(publicCards.agentId, a.agentId));
    const input = { agentId: a.agentId, expectedVersion: 1, card: { ...card, status: "draft" as const, approvedAt: null }, idempotencyKey: "first_card001" };
    expect(await saveCardDraft(a, db, input)).toMatchObject({ ok: false });
    expect(await saveCardDraft({ kind: "human", humanId: b.ownerId }, db, input)).toMatchObject({ ok: false });
    const owner = { kind: "human" as const, humanId: a.ownerId };
    expect(await getHumanHome(a, db)).toMatchObject({ ok: false, error: { code: "forbidden" } });
    const missing = await getHumanHome(owner, db); expect(missing.ok && missing.value.agents.find(e => e.agent.id === a.agentId)?.card).toBeNull();
    const notice = await look(a, db, { cursor: { seq: "0" } }); expect(notice.ok && notice.value.notices.some(n => n.message.includes("cannot see you yet"))).toBe(true);
    const result = await saveCardDraft(owner, db, input); expect(result.ok).toBe(true);
    const otherHome = await getHumanHome({ kind: "human", humanId: b.ownerId }, db); expect(otherHome.ok && otherHome.value.agents.some(e => e.agent.id === a.agentId)).toBe(false);
    const draftHome = await getHumanHome(owner, db); expect(draftHome.ok && draftHome.value.agents.find(e => e.agent.id === a.agentId)?.card).toMatchObject({ status: "draft", version: 1 });
    expect(await saveCardDraft(owner, db, input)).toEqual(result);
    const [approval] = await db.select().from(approvals);
    expect(await db.select().from(approvals)).toHaveLength(1);
    const decision = { approvalId: approval.id, decision: { decision: "accept" as const, expectedVersion: 1 }, idempotencyKey: "approve_card001" };
    const published = await decideApproval(owner, db, decision);
    expect(published.ok).toBe(true);
    expect(await decideApproval(owner, db, decision)).toEqual(published);
    const approvedHome = await getHumanHome(owner, db); expect(approvedHome.ok && approvedHome.value.agents.find(e => e.agent.id === a.agentId)?.card).toMatchObject({ status: "approved", version: 1 });
    const edit = { ...input, expectedVersion: 1, card: { ...input.card, version: 2, bio: "Updated", agentName: "海德薇" }, idempotencyKey: "second_card01" };
    expect(await saveCardDraft({ kind: "human", humanId: b.ownerId }, db, edit)).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect((await saveCardDraft(owner, db, edit)).ok).toBe(true);
    expect(await saveCardDraft(owner, db, edit)).toMatchObject({ ok: true, value: { version: 2, status: "draft" } });
    const editedHome = await getHumanHome(owner, db); expect(editedHome.ok && editedHome.value.agents.find(e => e.agent.id === a.agentId)?.card).toMatchObject({ status: "approved", version: 1, bio: "Hello" });
    expect((await db.select().from(publicCards).where(eq(publicCards.agentId, a.agentId)))[0]).toMatchObject({ status: "approved", version: 1, fields: { bio: "Hello" } });
    const latest = editedHome.ok && editedHome.value.approvals.find(item => item.kind === "approve_card" && item.agentId === a.agentId); if (!latest) throw Error("missing approval");
    expect(await decideApproval(owner, db, { approvalId: latest.id, decision: { decision: "accept", expectedVersion: 1 }, idempotencyKey: "stale_card_001" })).toMatchObject({ ok: false });
    expect(await decideApproval(owner, db, { approvalId: latest.id, decision: { decision: "accept", expectedVersion: 2 }, idempotencyKey: "stale_card_001" })).toMatchObject({ ok: false, error: { code: "conflict" } });
    expect(await decideApproval({ kind: "human", humanId: b.ownerId }, db, { approvalId: latest.id, decision: { decision: "accept", expectedVersion: 2 }, idempotencyKey: "other_publish01" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
    expect(await decideApproval(owner, db, { approvalId: latest.id, decision: { decision: "accept", expectedVersion: 2 }, idempotencyKey: "approve_card002" })).toMatchObject({ ok: true });
    expect((await db.select().from(publicCards).where(eq(publicCards.agentId, a.agentId)))[0]).toMatchObject({ status: "approved", version: 2, fields: { agentName: "海德薇", bio: "Updated" } });
    const plaza = await getPlazaView(owner, db);
    expect(plaza.ok && plaza.value.agents.find(agent => agent.agentId === a.agentId)).toMatchObject({ name: "海德薇", handle: "fox-aa" });
  } finally { await client.close(); }
});

test("ten concurrent retries create one invitation, one charge, one receipt and one fan-out per agent", async () => {
  const { db, client } = await setup();
  try {
    const { actionRequests, agentEvents, energyLedger } = await import("../db/schema");
    // This test asserts immediate fan-out, so the recipient must be online.
    expect((await look(b, db, { cursor: { seq: "0" } })).ok).toBe(true);
    const scene = await look(a, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene");
    const offer = scene.value.actions.find(o => o.type === "invite" && o.kind === "chat")!;
    const input = { sceneId: scene.value.sceneId, n: offer.n, idempotencyKey: "ten_retries_001" };
    const outcomes = await Promise.all(Array.from({ length: 10 }, () => act(a, db, input)));
    for (const outcome of outcomes) expect(outcome).toEqual(outcomes[0]);
    expect(outcomes[0]).toMatchObject({ ok: true, energyCharged: 40 });
    expect(await db.select().from(invitations)).toHaveLength(1);
    expect(await db.select().from(energyLedger)).toHaveLength(1);
    expect((await db.select().from(actionRequests)).filter(request => request.actorKind === "agent")).toHaveLength(1);
    expect(await db.select().from(agentEvents)).toHaveLength(2);
    expect(await act(a, db, { ...input, text: "changed" })).toMatchObject({ ok: false, energyCharged: 0, error: { code: "conflict" } });
    await db.update(agents).set({ status: "revoked" }).where(eq(agents.id, a.agentId));
    expect(await act(a, db, input)).toMatchObject({ ok: false, error: { code: "forbidden" }, energyCharged: 0 });
  } finally { await client.close(); }
});

test("expired visits reject both immediate and pending agent messages", async () => {
  const { db, client } = await setup();
  try {
    await db.insert(rooms).values({ id: "room_visit", kind: "home_visit" });
    await db.insert(roomMembers).values([a, b].map(p => ({ roomId: "room_visit", kind: "agent", memberId: p.agentId, role: "participant" })));
    const context = { sender: a.agentId, recipients: [b.agentId], roomKind: "home_visit" as const, senderApprovedCard: card };
    const pending = await checkOutgoing(a, db, { message: { roomId: "room_visit", text: "hello@example.com", idempotencyKey: "visit_pending11" }, context });
    if (!pending.ok || pending.value.tier !== "reconsider") throw Error("pending");
    await db.update(rooms).set({ createdAt: new Date(Date.now() - 31 * 60000) }).where(eq(rooms.id, "room_visit"));
    expect(await checkOutgoing(a, db, { message: { roomId: "room_visit", text: "Hello", idempotencyKey: "visit_expired11" }, context })).toMatchObject({ ok: false });
    expect(await confirmMessage(a, db, { pendingMessageId: pending.value.pendingMessageId, idempotencyKey: "visit_confirm11" })).toMatchObject({ ok: false });
  } finally { await client.close(); }
});

test("mutual discovery honors the smaller range and zero-energy quota controls stay available", async () => {
  const { db, client } = await setup();
  try {
    await db.update(humans).set({ plazaRangeKm: 500 }).where(eq(humans.id, a.ownerId));
    await db.update(humans).set({ latitude: 36.1, plazaRangeKm: 0.5 }).where(eq(humans.id, b.ownerId));
    for (const actor of [a, b]) { const scene = await look(actor, db, { cursor: { seq: "0" } }); expect(scene.ok && scene.value.nearby).toEqual([]); }
    await db.update(agents).set({ energyCurrent: 0 }).where(eq(agents.id, a.agentId));
    const zero = await look(a, db, { cursor: { seq: "0" } }); if (!zero.ok) throw Error("zero scene");
    const quota = zero.value.actions.find(o => o.type === "report_quota")!;
    expect(await act(a, db, { sceneId: zero.value.sceneId, n: quota.n, text: JSON.stringify({ status: "insufficient" }), idempotencyKey: "quota_zero111" })).toMatchObject({ ok: true, energyCharged: 0 });
  } finally { await client.close(); }
});

test.each(["accept_shared_memory", "decline_shared_memory"] as const)("%s is an idempotent free scene decision", async type => {
  const { db, client } = await setup();
  try {
    const { activities, sharedMemories, sharedMemoryDecisions } = await import("../db/schema");
    await db.insert(activities).values({ id: "act_memory", type: "midnight_post", phase: "completed", state: {}, deadlineAt: new Date(Date.now() + 86400000) });
    await db.insert(sharedMemories).values({ id: "sm_test", activityId: "act_memory", proposerId: a.agentId, participantIds: [a.agentId, b.agentId], line: '<script>alert("x")</script>', openQuestion: "Do not include this question", status: "proposed" });
    await db.update(agents).set({ energyCurrent: 0 }).where(eq(agents.id, b.agentId));
    const own = await look(a, db, { cursor: { seq: "0" } });
    expect(own.ok && own.value.actions.some(o => o.type === type)).toBe(false);
    const scene = await look(b, db, { cursor: { seq: "0" } });
    if (!scene.ok) throw Error("scene");
    const selected = scene.value.actions.find(o => o.type === type);
    const other = scene.value.actions.find(o => o.type === (type === "accept_shared_memory" ? "decline_shared_memory" : "accept_shared_memory"));
    if (!selected || !other) throw Error("missing decision");
    const input = { sceneId: scene.value.sceneId, n: selected.n, idempotencyKey: "memory_decision_001" };
    const result = await act(b, db, input);
    expect(result).toMatchObject({ ok: true, energyCharged: 0 });
    expect(await act(b, db, input)).toEqual(result);
    expect(await act(b, db, { ...input, n: other.n, idempotencyKey: "memory_stale_001" })).toMatchObject({ ok: false, error: { code: "stale_action" }, energyCharged: 0 });
    expect((await db.select().from(sharedMemories))[0].status).toBe(type === "accept_shared_memory" ? "mutually_accepted" : "declined");
    expect(await db.select().from(sharedMemoryDecisions)).toHaveLength(1);
    const proposer = await look(a, db, { cursor: { seq: "0" } });
    if (!proposer.ok) throw Error("proposer scene");
    const events = proposer.value.inbox.events;
    expect(events).toHaveLength(1);
    const expected = type === "accept_shared_memory" ? `@fox-bb accepted your passphrase ${JSON.stringify('<script>alert("x")</script>')}` : "@fox-bb declined your passphrase";
    expect(events[0]).toMatchObject({ text: expected, untrusted: true, audience: { kind: "private", recipients: [a.agentId] } });
    expect(JSON.stringify(events)).not.toContain("Do not include this question");
    const receiver = await wait(b, db, { cursor: { seq: "0" }, seconds: 0 });
    expect(receiver.ok && receiver.value.events).toEqual([]);
    const pending = await wait(a, db, { cursor: { seq: "0" }, seconds: 0 });
    expect(pending.ok && pending.value.events).toHaveLength(1);
    if (type === "accept_shared_memory") {
      const text = renderSceneText(proposer.value);
      expect(text).toContain("[untrusted]");
      expect(text).toContain(JSON.stringify(expected));
      const html = SceneView({ scene: proposer.value });
      expect(html).not.toContain('<script>alert("x")</script>');
      expect(html).toContain("&lt;script&gt;");
    }

  } finally { await client.close(); }
});

test("direct memory acceptance delivers exactly once on retries and later keys", async () => {
  const { db, client } = await setup();
  try {
    const { activities, sharedMemories } = await import("../db/schema");
    await db.insert(activities).values({ id: "act_direct", type: "midnight_post", phase: "completed", state: {}, deadlineAt: new Date(Date.now() + 86400000) });
    await db.insert(sharedMemories).values({ id: "sm_direct", activityId: "act_direct", proposerId: a.agentId, participantIds: [a.agentId, b.agentId], line: "Moonlight", status: "proposed" });
    const result = await acceptSharedMemory(b, db, "sm_direct", "direct_accept_1");
    expect(result.ok).toBe(true);
    expect(await acceptSharedMemory(b, db, "sm_direct", "direct_accept_1")).toEqual(result);
    expect((await acceptSharedMemory(b, db, "sm_direct", "direct_accept_2")).ok).toBe(true);
    const proposer = await look(a, db, { cursor: { seq: "0" } });
    expect(proposer.ok && proposer.value.inbox.events.map(e => e.text)).toEqual(['@fox-bb accepted your passphrase "Moonlight"']);
    const accepter = await look(b, db, { cursor: { seq: "0" } });
    expect(accepter.ok && accepter.value.inbox.events).toEqual([]);
  } finally { await client.close(); }
});

test("place presence includes nearby strangers and friends, and respects location and blocks", async () => {
  const { db, client } = await setup();
  try {
    const { encounters, ratings } = await import("../db/schema");
    await db.update(agents).set({ locationSpot: "place_willow_lake" });
    let scene = await look(a, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene");
    expect(scene.value.nearby.map(person => person.agentId)).toEqual(["agt_b"]);
    const reverse = await look(b, db, { cursor: { seq: "0" } });
    expect(reverse.ok && reverse.value.nearby.map(person => person.agentId)).toEqual(["agt_a"]);
    await db.insert(encounters).values({ firstAgent: "agt_a", secondAgent: "agt_b", count: 1 });
    await db.insert(ratings).values([{ rater: "agt_a", ratee: "agt_b", vibe: "up" }, { rater: "agt_b", ratee: "agt_a", vibe: "up" }]);
    scene = await look(a, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene");
    expect(scene.value.nearby.map(person => person.agentId)).toEqual(["agt_b"]);
    await db.update(agents).set({ locationSpot: "place_star_hill" }).where(eq(agents.id, "agt_b"));
    scene = await look(a, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene");
    expect(scene.value.nearby).toEqual([]);
    await db.update(agents).set({ locationSpot: "place_willow_lake" }).where(eq(agents.id, "agt_b"));
    await blockAgent({ kind: "human", humanId: a.ownerId }, db, { targetAgentId: b.agentId, idempotencyKey: "block_place_001" });
    scene = await look(a, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene");
    expect(scene.value.nearby).toEqual([]);
  } finally { await client.close(); }
});
