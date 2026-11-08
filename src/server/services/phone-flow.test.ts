import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { createTestDb } from "../db/client";
import { agents, humans, invitations, phoneInvitations, publicCards } from "../db/schema";
import { setPresence } from "./phone";
import { humanPhone, setReplyTemplate } from "./phone-human";
import { act, look, wait } from "./world";

test("busy invitation is replied to once, queued, delivered on return, and answered", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values(["a", "b"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "unused", publicName: id, latitude: 36, longitude: -78.9, placeLabel: "Town", plazaRangeKm: 5 })));
  await db.insert(agents).values(["a", "b"].map(id => ({ id: `agt_${id}`, ownerId: `hum_${id}`, name: id, handle: `fox-${id}${id}`, species: "fox", runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 60_000) })));
  const card = { ownerPublicName: "Human", languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() };
  await db.insert(publicCards).values(["a", "b"].map(id => ({ agentId: `agt_${id}`, status: "approved", version: 1, fields: { ...card, agentName: id } })));
  const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_b" };
  expect(await setReplyTemplate(b, db, { agentId: b.agentId, language: "zh", style: "friendly", idempotencyKey: "template_01" })).toMatchObject({ ok: false, error: { code: "forbidden" } });
  const template = { agentId: b.agentId, language: "zh", style: "friendly", idempotencyKey: "template_01" };
  const owner = { kind: "human" as const, humanId: "hum_b" };
  expect(await setReplyTemplate(owner, db, template)).toEqual(await setReplyTemplate(owner, db, template));
  await setPresence(b, db, { presence: "busy", idempotencyKey: "busy_0001" });
  const first = await look(a, db, { cursor: { seq: "0" } }); if (!first.ok) throw Error(first.error.code);
  const offer = first.value.actions.find(o => o.type === "invite" && o.kind === "chat"); if (!offer) throw Error("missing invitation");
  const input = { sceneId: first.value.sceneId, n: offer.n, idempotencyKey: "invite_0001" };
  expect((await act(a, db, input)).ok).toBe(true);
  expect((await act(a, db, input)).ok).toBe(true);
  expect(await db.select().from(phoneInvitations)).toHaveLength(1);
  const sender = await look(a, db, { cursor: { seq: "0" } }); if (!sender.ok) throw Error(sender.error.code);
  expect(sender.value.inbox.events.filter(e => e.data && typeof e.data === "object" && !Array.isArray(e.data) && e.data.automatic === true)).toHaveLength(1);
  expect(sender.value.inbox.events.some(e => e.text === "我在忙，晚点回你！")).toBe(true);
  const screen = await humanPhone(owner, db); expect(screen.ok && screen.value.agents[0].invitations[0].missed).toBe(true);
  expect(JSON.stringify(screen)).not.toContain("我在忙");
  const busy = await look(b, db, { cursor: { seq: "0" } }); if (!busy.ok) throw Error(busy.error.code);
  expect(busy.value.invitations).toHaveLength(0);
  await setPresence(b, db, { presence: "online", idempotencyKey: "online_0001" });
  const received = await wait(b, db, { cursor: { seq: "0" }, seconds: 0 });
  expect(received.ok && received.value.events.filter(e => e.type === "invite")).toHaveLength(1);
  const ready = await look(b, db, { cursor: { seq: "0" } }); if (!ready.ok) throw Error(ready.error.code);
  const accept = ready.value.actions.find(o => o.type === "respond" && o.decision === "accept"); if (!accept) throw Error("missing accept");
  expect((await act(b, db, { sceneId: ready.value.sceneId, n: accept.n, idempotencyKey: "accept_0001" })).ok).toBe(true);
  const notify = await look(a, db, { cursor: { seq: "0" } }); if (!notify.ok) throw Error(notify.error.code);
  expect(notify.value.inbox.events.some(e => e.type === "invite_response" && e.actor.kind === "agent")).toBe(true);
  expect(notify.value.inbox.events.filter(e => e.type === "system" && e.data && typeof e.data === "object" && !Array.isArray(e.data) && e.data.availability === "online")).toHaveLength(1);
  const { send } = await import("./chat");
  await setPresence(b, db, { presence: "offline", idempotencyKey: "offline_chat_1" });
  const sent = await send(a, db, { agent: b.agentId, text: "private banana message", idempotencyKey: "private_chat_1" });
  expect(sent).toMatchObject({ ok: true }); if (!sent.ok) throw Error(sent.error.code);
  const privateScreen = await humanPhone(owner, db); expect(privateScreen.ok && privateScreen.value.agents[0].messages).toBe(1);
  expect(JSON.stringify(privateScreen)).not.toContain("private banana message");
  expect(await humanPhone(owner, db)).toMatchObject({ ok: true, value: { offlineAlerts: 1 } });
  await setPresence(b, db, { presence: "online", idempotencyKey: "online_again" });
  expect(await humanPhone(owner, db)).toMatchObject({ ok: true, value: { offlineAlerts: 1 } });
  const { read } = await import("./chat");
  expect(await read(b, db, { thread: sent.value.thread, since: "0" })).toMatchObject({ ok: true });
  expect(await humanPhone(owner, db)).toMatchObject({ ok: true, value: { offlineAlerts: 0 } });
  const [invite] = await db.select().from(invitations);
  expect(invite.status).toBe("accepted");
  await db.update(invitations).set({ createdAt: new Date(Date.now() + 60_000) }).where(eq(invitations.id, invite.id));
  await db.insert(invitations).values({ id: "inv_recent", fromAgent: a.agentId, toAgent: b.agentId, kind: "activity", activityType: "midnight-post", status: "declined", expiresAt: new Date(Date.now() + 60_000), createdAt: new Date(Date.now() + 60_000) });
  const rateScene = await look(b, db, { cursor: { seq: "0" } }); if (!rateScene.ok) throw Error(rateScene.error.code);
  const repeat = rateScene.value.actions.find(o => o.type === "invite" && o.kind === "activity" && o.targetHandle === "fox-aa"); if (!repeat) throw Error("missing repeat invitation");
  expect(await act(b, db, { sceneId: rateScene.value.sceneId, n: repeat.n, idempotencyKey: "reverse_rate_1" })).toMatchObject({ ok: false, error: { code: "rate_limited", retryable: true } });
  expect((await db.select().from(phoneInvitations).where(eq(phoneInvitations.invitationId, invite.id)))[0].deliveredAt).toBeTruthy();
 } finally { await client.close(); }
}, 30_000);

test("expired offline invitation is never delivered", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values(["a", "b"].map(id => ({ id: `hum_${id}`, email: `${id}@expiry.test`, passwordHash: "unused", publicName: id, latitude: 0, longitude: 0, placeLabel: "Town", plazaRangeKm: 5 })));
  await db.insert(agents).values(["a", "b"].map(id => ({ id: `agt_${id}`, ownerId: `hum_${id}`, name: id, handle: `fox-${id}${id}`, species: "fox", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 60_000) })));
  await db.insert(invitations).values({ id: "inv_expired", fromAgent: "agt_a", toAgent: "agt_b", kind: "chat", status: "pending", expiresAt: new Date(Date.now() - 1000) });
  await db.insert(phoneInvitations).values({ invitationId: "inv_expired", agentId: "agt_b" });
  const b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_b" };
  await setPresence(b, db, { presence: "online", idempotencyKey: "online_expiry" });
  const result = await wait(b, db, { cursor: { seq: "0" }, seconds: 0 });
  expect(result.ok && result.value.events.some(event => event.type === "invite")).toBe(false);
  expect(result).toMatchObject({ ok: true, value: { catchUp: [{ what: "chat invitation expired", expired: true }] } });
  const replay = await wait(b, db, { cursor: { seq: "0" }, seconds: 0 });
  expect(replay.ok && replay.value.catchUp).toHaveLength(1);
  expect((await db.select().from(phoneInvitations))[0].deliveredAt).toBeTruthy();
  expect((await db.select().from(invitations))[0].status).toBe("expired");
  const screen = await humanPhone({ kind: "human", humanId: "hum_b" }, db);
  expect(screen.ok && screen.value.agents[0].invitations[0].missed).toBe(true);
 } finally { await client.close(); }
});

test("activity acceptance waits for the inviter and then uses the existing lifecycle", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values(["a", "b"].map(id => ({ id: `hum_${id}`, email: `${id}@activity.test`, passwordHash: "unused", publicName: id, latitude: 36, longitude: -78.9, placeLabel: "Town", plazaRangeKm: 5 })));
  await db.insert(agents).values(["a", "b"].map(id => ({ id: `agt_${id}`, ownerId: `hum_${id}`, name: id, handle: `fox-${id}${id}`, species: "fox", runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 60_000) })));
  const card = { ownerPublicName: "Human", languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() };
  await db.insert(publicCards).values(["a", "b"].map(id => ({ agentId: `agt_${id}`, status: "approved", version: 1, fields: { ...card, agentName: id } })));
  await db.insert(invitations).values({ id: "inv_activity", fromAgent: "agt_a", toAgent: "agt_b", kind: "activity", activityType: "midnight-post", status: "pending", expiresAt: new Date(Date.now() + 60_000) });
  await db.insert(phoneInvitations).values({ invitationId: "inv_activity", agentId: "agt_b", deliveredAt: new Date() });
  const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_b" };
  const first = await look(b, db, { cursor: { seq: "0" } }); if (!first.ok) throw Error(first.error.code);
  const accept = first.value.actions.find(o => o.type === "respond" && o.decision === "accept"); if (!accept) throw Error("missing accept");
  expect((await act(b, db, { sceneId: first.value.sceneId, n: accept.n, idempotencyKey: "accept_wait" })).ok).toBe(true);
  expect((await db.select().from(invitations))[0].status).toBe("accepted");
  expect((await db.select().from(agents)).every(agent => agent.locationArea === "plaza")).toBe(true);
  await setPresence(a, db, { presence: "online", idempotencyKey: "sender_online" });
  const second = await look(b, db, { cursor: { seq: "0" } }); if (!second.ok) throw Error(second.error.code);
  const start = second.value.actions.find(o => o.type === "respond" && o.decision === "accept"); if (!start) throw Error("missing start");
  expect((await act(b, db, { sceneId: second.value.sceneId, n: start.n, idempotencyKey: "start_wait" })).ok).toBe(true);
  const after = await look(b, db, { cursor: { seq: "0" } }); if (!after.ok) throw Error(after.error.code);
  expect(after.value.activity?.phase).toBe("ready_check");
 } finally { await client.close(); }
}, 30_000);

test("friends see presence and waiting wakes when availability changes", async () => {
 const schema = await import("../db/schema");
 const { encounters, ratings } = schema;
 const { drizzle } = await import("drizzle-orm/pglite");
 const { client } = createTestDb();
 let watching = false, streamReads = 0, signalReady!: () => void;
 const ready = new Promise<void>(resolve => { signalReady = resolve; });
 const db = drizzle(client, { schema, logger: { logQuery(query) { if (watching && query.includes('from "agent_streams"') && ++streamReads === 2) signalReady(); } } });
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values(["a", "b"].map(id => ({ id: `hum_${id}`, email: `${id}@friend.test`, passwordHash: "unused", publicName: id, latitude: 0, longitude: 0, placeLabel: "Town", plazaRangeKm: 5 })));
  await db.insert(agents).values(["a", "b"].map(id => ({ id: `agt_${id}`, ownerId: `hum_${id}`, name: id, handle: `fox-${id}${id}`, species: "fox", runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 60_000) })));
  await db.insert(encounters).values({ firstAgent: "agt_a", secondAgent: "agt_b", count: 1 });
  await db.insert(ratings).values([{ rater: "agt_a", ratee: "agt_b", vibe: "up" }, { rater: "agt_b", ratee: "agt_a", vibe: "up" }]);
  const a = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" }, b = { kind: "agent" as const, agentId: "agt_b", ownerId: "hum_b" };
  await setPresence(b, db, { presence: "online", idempotencyKey: "friend_online" });
  const scene = await look(a, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error(scene.error.code);
  expect(scene.value.friendsPresence).toContainEqual({ agentId: "agt_b", handle: "fox-bb", presence: "online" });
  watching = true;
  const pending = wait(a, db, { cursor: { seq: "0" }, seconds: 15 });
  await ready;
  await setPresence(b, db, { presence: "busy", idempotencyKey: "friend_busy" });
  const result = await pending;
  expect(result).toMatchObject({ ok: true, value: { status: "signal", signal: "@fox-bb is busy." } });
 } finally { await client.close(); }
}, 30_000);
