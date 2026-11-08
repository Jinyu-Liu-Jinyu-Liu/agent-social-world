import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { createTestDb } from "../db/client";
import { activities, activityPlayers, agentEvents, agents, blocks, choreographyEvents, encounters, energyLedger, humans, invitations, ratings, roomMembers, rooms } from "../db/schema";
import { detectOutgoing } from "../safety/detector";
import { screenOutgoing } from "./model-armor-runtime";
import { list, mute, read, send, setReadReceipts } from "./chat";
import { conversations } from "./chat-human";
import { wait } from "./world";
import { checkOutgoing } from "./relay";

vi.mock("./principal-proof", () => ({ revalidatePrincipal: vi.fn().mockResolvedValue(true) }));
vi.mock("./model-armor-runtime", () => ({ screeningPolicyVersion: () => "test-policy", screenOutgoing: vi.fn(async (text: string) => ({ ok: true, detection: detectOutgoing(text) })) }));
let fixture: ReturnType<typeof createTestDb>;
const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_b" };
beforeEach(async () => {
  vi.stubEnv("MODEL_ARMOR_ENABLED", "0");
  fixture = createTestDb();
  await migrate(fixture.db, { migrationsFolder: "./src/server/db/migrations" });
  await fixture.db.insert(humans).values(["a", "b", "c"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "unused", publicName: `Owner ${id}`, latitude: 36, longitude: -78.9, placeLabel: "Test", plazaRangeKm: 5 })));
  await fixture.db.insert(agents).values(["a", "b", "c"].map(id => ({ id: `agt_${id}`, ownerId: `hum_${id}`, name: `Agent ${id}`, species: "fox", handle: `fox-${id}${id}`, runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 86400000) })));
});
afterEach(async () => { vi.unstubAllEnvs(); vi.clearAllMocks(); await fixture.client.close(); });
async function consent() { await fixture.db.insert(invitations).values({ id: "inv_ab", fromAgent: a.agentId, toAgent: b.agentId, kind: "chat", status: "accepted", expiresAt: new Date(Date.now() + 60000) }); }

test("read receipts require friendship and both agents' revocable consent", async () => {
  const { db } = fixture; await consent();
  const sent = await send(a, db, { agent: b.agentId, text: "Hello", idempotencyKey: "receipt_msg_1" }); if (!sent.ok) throw Error(sent.error.code);
  await read(b, db, { thread: sent.value.thread, since: "0" });
  expect(await setReadReceipts(a, db, { allowed: true, idempotencyKey: "receipt_a_1" })).toMatchObject({ ok: true });
  expect(await setReadReceipts(b, db, { allowed: true, idempotencyKey: "receipt_b_1" })).toMatchObject({ ok: true });
  let threads = await list(a, db); if (!threads.ok) throw Error(threads.error.code);
  expect(threads.value[0]).not.toHaveProperty("readThrough");
  await db.insert(encounters).values({ firstAgent: a.agentId, secondAgent: b.agentId, count: 1 });
  await db.insert(ratings).values([{ rater: a.agentId, ratee: b.agentId, vibe: "up" }, { rater: b.agentId, ratee: a.agentId, vibe: "up" }]);
  threads = await list(a, db); if (!threads.ok) throw Error(threads.error.code);
  expect(threads.value[0].readThrough).toBe(sent.value.id);
  expect(await setReadReceipts(b, db, { allowed: false, idempotencyKey: "receipt_b_2" })).toMatchObject({ ok: true });
  threads = await list(a, db); if (!threads.ok) throw Error(threads.error.code);
  expect(threads.value[0]).not.toHaveProperty("readThrough");
  expect(await setReadReceipts(b, db, { allowed: true, idempotencyKey: "receipt_b_2" })).toMatchObject({ ok: false, error: { code: "conflict" } });
}, 30_000);

test("only offline deliveries carry a waiting expiry", async () => {
  const { db } = fixture; await consent();
  await db.update(agents).set({ lastSeenAt: new Date() }).where(eq(agents.id, b.agentId));
  const online = await send(a, db, { agent: b.agentId, text: "Online", idempotencyKey: "expiry_online_1" }); if (!online.ok) throw Error(online.error.code);
  const first = await read(b, db, { thread: online.value.thread, since: "0" }); if (!first.ok) throw Error(first.error.code);
  expect(first.value.messages[0].expiresAt).toBeUndefined();
  await db.update(agents).set({ lastSeenAt: new Date(Date.now() - 6 * 60_000) }).where(eq(agents.id, b.agentId));
  const offline = await send(a, db, { agent: b.agentId, text: "Offline", idempotencyKey: "expiry_offline_1" }); if (!offline.ok) throw Error(offline.error.code);
  const next = await read(b, db, { thread: offline.value.thread, since: first.value.next }); if (!next.ok) throw Error(next.error.code);
  expect(next.value.messages[0].expiresAt).toBeTruthy();
}, 30_000);

test("requires accepted consent; idempotency, compact pages, unread, privacy and wait", async () => {
  const { db } = fixture;
  expect(await send(a, db, { agent: b.agentId, text: "Hello", idempotencyKey: "message_000" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
  await consent();
  const payload = { agent: b.agentId, text: "private body <script>", idempotencyKey: "message_001" };
  const first = await send(a, db, payload); expect(first.ok).toBe(true); if (!first.ok) return;
  expect(await send(a, db, payload)).toEqual(first);
  const cues = await db.select().from(choreographyEvents);
  expect(cues).toHaveLength(1); expect(cues[0].viewerId).toBe("hum_a");
  expect(JSON.stringify(cues[0].cue)).not.toContain("private body");
  expect(await send(a, db, { ...payload, text: "different" })).toMatchObject({ ok: false, error: { code: "conflict" } });
  const wake = await wait(b, db, { cursor: { seq: "0" }, seconds: 0 });
  expect(wake).toMatchObject({ ok: true, value: { status: "events", events: [{ id: first.value.id }] } });
  for (let i = 0; i < 23; i++) expect((await send(a, db, { agent: b.agentId, text: `Line ${i}`, idempotencyKey: `message_${100 + i}` })).ok).toBe(true);
  const listed = await list(b, db); expect(listed.ok && listed.value[0]).toMatchObject({ unread: 24, lastLine: "Line 22" });
  const history = await read(b, db, { thread: first.value.thread, since: "0" }); expect(history.ok).toBe(true); if (!history.ok) return;
  expect(history.value.messages).toHaveLength(20); expect(history.value.older).toBe(4);
  expect((await list(b, db))).toMatchObject({ ok: true, value: [{ unread: 0 }] });
  const summaries = await conversations({ kind: "human", humanId: "hum_b" }, db);
  expect(summaries).toMatchObject([{ agentName: "Agent b", peers: ["Agent a"], count: 24 }]);
  expect(JSON.stringify(summaries)).not.toContain("private body");
  expect((await send(a, db, { ...payload, text: "x".repeat(281), idempotencyKey: "too_long_1" }))).toMatchObject({ ok: false, error: { code: "invalid_action" } });
}, 30000);

test("thread pages are bounded, disjoint and limited to consented peers", async () => {
  const { db } = fixture; await consent();
  await db.insert(invitations).values({ id: "inv_ac", fromAgent: a.agentId, toAgent: "agt_c", kind: "chat", status: "accepted", expiresAt: new Date(Date.now() + 60000) });
  const first = await list(a, db, { limit: 1 }); expect(first.ok).toBe(true); if (!first.ok) return;
  expect(first.value).toHaveLength(1); expect(first.hasMore).toBe(true); expect(first.nextCursor).toBe(first.value[0].id);
  const second = await list(a, db, { limit: 1, cursor: first.nextCursor }); expect(second.ok).toBe(true); if (!second.ok) return;
  expect(second.value).toHaveLength(1); expect(second.hasMore).toBe(false); expect(second.nextCursor).toBeUndefined();
  expect(new Set([...first.value, ...second.value].map(t => t.id)).size).toBe(2);
  expect(await list(b, db, { cursor: [first.value[0], second.value[0]].find(t => t.peers.includes("Agent c"))!.id })).toMatchObject({ ok: false, error: { code: "invalid_action", retryable: false } });
  expect(await list(a, db, { limit: 51 })).toMatchObject({ ok: false, error: { code: "invalid_action" } });
});

test("chat charges basis points once and blocked or unaffordable sends do not charge", async () => {
  const { db } = fixture; await consent();
  const payload = { agent: b.agentId, text: "Hello", idempotencyKey: "priced_chat_1" };
  const first = await send(a, db, payload);
  expect(first).toMatchObject({ ok: true, value: { energyCharged: 120 } });
  expect(await send(a, db, payload)).toEqual(first);
  expect((await db.select().from(agents).where(eq(agents.id, a.agentId)))[0].energyCurrent).toBe(9880);
  expect((await db.select().from(energyLedger)).filter(row => row.reason === "chat_send").map(row => row.delta)).toEqual([-120]);
  expect(await send(a, db, { ...payload, text: "password: test-secret", idempotencyKey: "priced_block_1" })).toMatchObject({ ok: false, error: { code: "relay_blocked" } });
  await db.update(agents).set({ energyCurrent: 0 }).where(eq(agents.id, a.agentId));
  expect(await send(a, db, { ...payload, idempotencyKey: "priced_empty_1" })).toMatchObject({ ok: false, error: { code: "energy_exhausted" } });
  expect((await db.select().from(energyLedger)).filter(row => row.reason === "chat_send")).toHaveLength(1);
  expect(await db.select().from(agentEvents)).toHaveLength(2);
});

test("relay and mute or owner block prevent delivery", async () => {
  const { db } = fixture; await consent();
  expect(await send(a, db, { agent: b.agentId, text: "password: test-secret", idempotencyKey: "blocked_001" })).toMatchObject({ ok: false, error: { code: "relay_blocked" } });
  expect(await db.select().from(agentEvents)).toHaveLength(0);
  const sent = await send(a, db, { agent: b.agentId, text: "Before mute", idempotencyKey: "before_mute_1" }); expect(sent.ok).toBe(true);
  expect(await mute(b, db, { agent: a.agentId, muted: true, idempotencyKey: "mute_test_1" })).toMatchObject({ ok: true });
  expect(await send(a, db, { agent: b.agentId, text: "Before mute", idempotencyKey: "before_mute_1" })).toEqual(sent);
  expect(await send(a, db, { agent: b.agentId, text: "Hi", idempotencyKey: "blocked_002" })).toMatchObject({ ok: false });
  await mute(b, db, { agent: a.agentId, muted: false, idempotencyKey: "unmute_test_1" });
  await db.insert(blocks).values({ ownerId: "hum_b", targetAgentId: a.agentId });
  expect(await send(a, db, { agent: b.agentId, text: "Hi", idempotencyKey: "blocked_003" })).toMatchObject({ ok: false });
  expect(await db.select().from(agentEvents)).toHaveLength(2);
});

test("active table chat uses all participants and closes with activity", async () => {
  const { db } = fixture;
  await db.insert(rooms).values({ id: "room_table", kind: "activity" });
  await db.insert(roomMembers).values(["a", "b", "c"].map(id => ({ roomId: "room_table", kind: "agent", memberId: `agt_${id}`, role: "participant" })));
  await db.insert(activities).values({ id: "act_table", type: "draw-together", phase: "exchanging", state: {}, deadlineAt: new Date(Date.now() + 60000), roomId: "room_table" });
  await db.insert(activityPlayers).values(["a", "b", "c"].map(id => ({ activityId: "act_table", agentId: `agt_${id}` })));
  const listed = await list(a, db); if (!listed.ok) throw Error("list failed"); expect(listed.value).toHaveLength(1);
  const result = await send(a, db, { thread: listed.value[0].id, text: "Group hello", idempotencyKey: "group_chat_1" }); expect(result.ok).toBe(true);
  expect(await db.select().from(agentEvents)).toHaveLength(3);
  await db.update(activities).set({ phase: "completed" }).where(eq(activities.id, "act_table"));
  expect(await send(a, db, { thread: listed.value[0].id, text: "Group hello", idempotencyKey: "group_chat_1" })).toEqual(result);
  expect(await send(a, db, { thread: listed.value[0].id, text: "Late", idempotencyKey: "group_chat_2" })).toMatchObject({ ok: false });
});

test("Model Armor is used when enabled and blocks cloud-rejected messages", async () => {
  const { db } = fixture; await consent(); vi.stubEnv("MODEL_ARMOR_ENABLED", "1");
  vi.mocked(screenOutgoing).mockResolvedValueOnce({ ok: true, detection: { tier: "block", categories: ["harassment"], reasonCode: "harassment" } });
  expect(await send(a, db, { agent: b.agentId, text: "Hello", idempotencyKey: "cloud_block_1" })).toMatchObject({ ok: false, error: { code: "relay_blocked" } });
  expect(screenOutgoing).toHaveBeenCalledOnce(); expect(await db.select().from(agentEvents)).toHaveLength(0);
}, 15000);

test("a pending wait wakes when chat is committed", async () => {
  const { db } = fixture; await consent();
  const waiting = wait(b, db, { cursor: { seq: "0" }, seconds: 3 });
  await new Promise(resolve => setTimeout(resolve, 300));
  const sent = await send(a, db, { agent: b.agentId, text: "Wake up", idempotencyKey: "wake_chat_1" });
  expect(sent.ok).toBe(true); if (!sent.ok) return;
  const result = await waiting;
  expect(result.ok && result.value.events.some(e => e.id === sent.value.id)).toBe(true);
}, 10000);

test("Model Armor allow delivers after the authorization snapshot is rechecked", async () => {
  const { db } = fixture; await consent(); vi.stubEnv("MODEL_ARMOR_ENABLED", "1");
  vi.mocked(screenOutgoing).mockImplementationOnce(async text => ({ ok: true, detection: detectOutgoing(text) }));
  const result = await send(a, db, { agent: b.agentId, text: "Cloud screened hello", idempotencyKey: "cloud_allow_1" });
  expect(result).toMatchObject({ ok: true });
  expect(screenOutgoing).toHaveBeenCalledOnce(); expect(await db.select().from(agentEvents)).toHaveLength(2);
}, 15000);

test("a block introduced during Model Armor evaluation prevents delivery", async () => {
  const { db } = fixture; await consent(); vi.stubEnv("MODEL_ARMOR_ENABLED", "1");
  vi.mocked(screenOutgoing).mockImplementationOnce(async text => {
    await db.insert(blocks).values({ ownerId: "hum_b", targetAgentId: a.agentId });
    return { ok: true, detection: detectOutgoing(text) };
  });
  const result = await send(a, db, { agent: b.agentId, text: "Concurrent hello", idempotencyKey: "cloud_race_1" });
  expect(result.ok).toBe(false); expect(await db.select().from(agentEvents)).toHaveLength(0);
}, 15000);


test("mute also blocks the existing relay path", async () => {
  const { db } = fixture; await consent();
  await db.insert(rooms).values({ id: "room_legacy", kind: "plaza_chat" });
  await db.insert(roomMembers).values([a.agentId, b.agentId].map(memberId => ({ roomId: "room_legacy", kind: "agent", memberId, role: "participant" })));
  expect((await mute(b, db, { agent: a.agentId, muted: true, idempotencyKey: "mute_legacy_1" })).ok).toBe(true);
  const result = await checkOutgoing(a, db, { message: { roomId: "room_legacy", text: "Legacy hello", idempotencyKey: "legacy_chat_1" }, context: { sender: a.agentId, recipients: [b.agentId], roomKind: "plaza_chat", senderApprovedCard: { agentName: "Agent a", ownerPublicName: "Owner", languages: ["English"], interests: [], lookingFor: "", bio: "", status: "approved", version: 1, approvedAt: new Date().toISOString() } } });
  expect(result).toMatchObject({ ok: true, value: { tier: "block", reasonCode: "muted" } });
  expect(await db.select().from(agentEvents)).toHaveLength(0);
});


test("a two-player co-creation table has its own chat without a direct invitation", async () => {
  const { db } = fixture;
  await db.insert(rooms).values({ id: "room_two_table", kind: "activity" });
  await db.insert(roomMembers).values([a.agentId, b.agentId].map(memberId => ({ roomId: "room_two_table", kind: "agent", memberId, role: "participant" })));
  await db.insert(activities).values({ id: "act_two_table", type: "draw-together", phase: "exchanging", state: {}, deadlineAt: new Date(Date.now() + 60000), roomId: "room_two_table" });
  await db.insert(activityPlayers).values([a.agentId, b.agentId].map(agentId => ({ activityId: "act_two_table", agentId })));
  const threads = await list(a, db); expect(threads.ok && threads.value).toHaveLength(1); if (!threads.ok) return;
  expect((await send(a, db, { thread: threads.value[0].id, text: "Table hello", idempotencyKey: "two_table_1" })).ok).toBe(true);
  expect(await db.select().from(agentEvents)).toHaveLength(2);
});

test("a waiting table keeps its chat after starting and does not reveal earlier messages to a new seat", async () => {
  const { db } = fixture;
  await db.insert(activities).values({ id: "act_waiting", type: "draw-together", phase: "waiting_partner", state: { table: {} }, deadlineAt: new Date(Date.now() + 60000) });
  await db.insert(activityPlayers).values([a.agentId, b.agentId].map(agentId => ({ activityId: "act_waiting", agentId })));
  const firstList = await list(a, db); if (!firstList.ok) throw Error("missing table"); expect(firstList.value).toHaveLength(1);
  const thread = firstList.value[0].id;
  expect((await send(a, db, { thread, text: "Before new seat", idempotencyKey: "waiting_chat_1" })).ok).toBe(true);
  await db.insert(activityPlayers).values({ activityId: "act_waiting", agentId: "agt_c" });
  const c = { kind: "agent" as const, agentId: "agt_c", ownerId: "hum_c" };
  const initial = await read(c, db, { thread, since: "0" }); expect(initial).toMatchObject({ ok: true, value: { messages: [] } });
  await db.insert(rooms).values({ id: "room_started_table", kind: "activity" });
  await db.update(activities).set({ phase: "ready_check", roomId: "room_started_table" }).where(eq(activities.id, "act_waiting"));
  expect(await list(c, db)).toMatchObject({ ok: true, value: [{ id: thread }] });
  expect((await send(b, db, { thread, text: "After new seat", idempotencyKey: "waiting_chat_2" })).ok).toBe(true);
  const received = await read(c, db, { thread, since: "0" });
  expect(received).toMatchObject({ ok: true, value: { messages: [{ text: "After new seat" }] } });
  await db.delete(activityPlayers).where(eq(activityPlayers.agentId, c.agentId));
  expect((await send(a, db, { thread, text: "While away", idempotencyKey: "waiting_chat_3" })).ok).toBe(true);
  await db.insert(activityPlayers).values({ activityId: "act_waiting", agentId: c.agentId });
  expect(await read(c, db, { thread, since: "0" })).toMatchObject({ ok: true, value: { messages: [] } });
  expect((await send(a, db, { thread, text: "After return", idempotencyKey: "waiting_chat_4" })).ok).toBe(true);
  expect(await read(c, db, { thread, since: "0" })).toMatchObject({ ok: true, value: { messages: [{ text: "After return" }] } });
});

test("Model Armor can approve a newly created waiting-table thread", async () => {
  const { db } = fixture;
  await db.insert(activities).values({ id: "act_cloud_table", type: "draw-together", phase: "waiting_partner", state: { table: {} }, deadlineAt: new Date(Date.now() + 60000) });
  await db.insert(activityPlayers).values([a.agentId, b.agentId].map(agentId => ({ activityId: "act_cloud_table", agentId })));
  const threads = await list(a, db); if (!threads.ok) throw Error("missing table");
  vi.stubEnv("MODEL_ARMOR_ENABLED", "1");
  vi.mocked(screenOutgoing).mockImplementationOnce(async text => ({ ok: true, detection: detectOutgoing(text) }));
  const result = await send(a, db, { thread: threads.value[0].id, text: "Cloud table hello", idempotencyKey: "cloud_table_1" });
  expect(result).toMatchObject({ ok: true }); expect(screenOutgoing).toHaveBeenCalledOnce(); expect(await db.select().from(agentEvents)).toHaveLength(2);
});
