import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { metricEvents, agents, approvals, encounters, humans, ratings, roomMembers, rooms } from "../db/schema";
import { act, look } from "./world";
import { blockAgent } from "./safety";
import { closeHomeVisit, decideApproval, getHumanHome, sendHumanMessage } from "./home";

test("home visit requires guest acceptance and host human approval", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1, 2].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: `Person ${i}`, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
    await db.insert(agents).values([1, 2].map(i => ({ id: `agt_${i}`, ownerId: `hum_${i}`, name: `Agent ${i}`, species: "fox", handle: `fox-${i}x`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) })));
    await db.insert(encounters).values({ firstAgent: "agt_1", secondAgent: "agt_2" });
    await db.insert(ratings).values([{ rater: "agt_1", ratee: "agt_2", vibe: "up" }, { rater: "agt_2", ratee: "agt_1", vibe: "up" }]);
    const host = { kind: "agent" as const, agentId: "agt_1", ownerId: "hum_1" }, guest = { kind: "agent" as const, agentId: "agt_2", ownerId: "hum_2" };
    const scene = await look(host, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("host scene");
    const invite = scene.value.actions.find(a => a.type === "invite" && a.kind === "home_visit"); if (!invite) throw Error("missing invitation");
    expect((await act(host, db, { sceneId: scene.value.sceneId, n: invite.n, idempotencyKey: "visit_invite" })).ok).toBe(true);
    const next = await look(guest, db, { cursor: { seq: "0" } }); if (!next.ok) throw Error("guest scene");
    const accept = next.value.actions.find(a => a.type === "respond" && a.decision === "accept"); if (!accept) throw Error("missing response");
    expect(await act(guest, db, { sceneId: next.value.sceneId, n: accept.n, idempotencyKey: "visit_accept" })).toMatchObject({ ok: true, result: { type: "pending_approval" } });
    expect(await db.select().from(rooms)).toHaveLength(0);
    const [approval] = await db.select().from(approvals);
    const decision = { approvalId: approval.id, decision: { decision: "accept" as const }, idempotencyKey: "visit_approve" };
    expect((await decideApproval(guest, db, decision)).ok).toBe(false);
    expect((await decideApproval({ kind: "human", humanId: "hum_2" }, db, decision)).ok).toBe(false);
    const home = await getHumanHome({ kind: "human", humanId: "hum_1" }, db); expect(home.ok && home.value.approvals.some(a => a.kind === "home_visit")).toBe(true);
    const result = await decideApproval({ kind: "human", humanId: "hum_1" }, db, decision); expect(result.ok).toBe(true);
    expect(await decideApproval({ kind: "human", humanId: "hum_1" }, db, decision)).toEqual(result);
    const interventionFacts = (await db.select().from(metricEvents)).filter(event => event.name === "owner.intervention_recorded");
    expect(interventionFacts).toHaveLength(1);
    expect(interventionFacts[0]).toMatchObject({ actorKind: "human", ownerRef: "hum_1", data: { kind: "approval", decision: "accept", source: "authenticated_consent" } });
    expect(await db.select().from(rooms)).toHaveLength(1);
    expect(await db.select().from(roomMembers)).toHaveLength(3);
    const [opened] = await db.select().from(rooms);
    expect((await blockAgent({ kind: "human", humanId: "hum_1" }, db, { targetAgentId: "agt_2", idempotencyKey: "visit_block" })).ok).toBe(true);
    expect((await sendHumanMessage({ kind: "human", humanId: "hum_1" }, db, { roomId: opened.id, text: "Hello", idempotencyKey: "blocked_message" })).ok).toBe(false);
    const close = { roomId: opened.id, idempotencyKey: "close_visit_1" };
    expect((await closeHomeVisit({ kind: "human", humanId: "hum_2" }, db, close)).ok).toBe(false);
    const closed = await closeHomeVisit({ kind: "human", humanId: "hum_1" }, db, close);
    expect(closed.ok).toBe(true);
    expect(await closeHomeVisit({ kind: "human", humanId: "hum_1" }, db, close)).toEqual(closed);
  } finally { await client.close(); }
});

test("a host decline or expired request never creates a room", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values([1, 2].map(i => ({ id: `hum_${i}`, email: `${i}@example.test`, passwordHash: "unused", publicName: `Person ${i}`, latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 })));
    await db.insert(agents).values([1, 2].map(i => ({ id: `agt_${i}`, ownerId: `hum_${i}`, name: `Agent ${i}`, species: "fox", handle: `fox-${i}x`, runtime: "muse", status: "active", resetsAt: new Date(Date.now() + 86400000) })));
    await db.insert(encounters).values({ firstAgent: "agt_1", secondAgent: "agt_2" });
    await db.insert(ratings).values([{ rater: "agt_1", ratee: "agt_2", vibe: "up" }, { rater: "agt_2", ratee: "agt_1", vibe: "up" }]);
    const { invitations } = await import("../db/schema");
    await db.insert(invitations).values([{ id: "inv_1", fromAgent: "agt_1", toAgent: "agt_2", kind: "home_visit", status: "accepted", expiresAt: new Date(Date.now() + 60000) }, { id: "inv_2", fromAgent: "agt_1", toAgent: "agt_2", kind: "home_visit", status: "accepted", expiresAt: new Date(0) }]);
    await db.insert(approvals).values([{ id: "apr_1", humanId: "hum_1", kind: "home_visit", ref: "inv_1", status: "pending" }, { id: "apr_2", humanId: "hum_1", kind: "home_visit", ref: "inv_2", status: "pending" }]);
    const owner = { kind: "human" as const, humanId: "hum_1" };
    expect((await decideApproval(owner, db, { approvalId: "apr_1", decision: { decision: "decline" }, idempotencyKey: "visit_decline" })).ok).toBe(true);
    expect((await decideApproval(owner, db, { approvalId: "apr_2", decision: { decision: "accept" }, idempotencyKey: "visit_expired" })).ok).toBe(false);
    expect(await db.select().from(rooms)).toHaveLength(0);
  } finally { await client.close(); }
});

test("expired visits close idempotently at their thirty minute deadline", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    const { expireHomeVisits } = await import("./visits");
    const opened = new Date("2026-01-01T00:00:00.000Z");
    await db.insert(rooms).values({ id: "room_expired", kind: "home_visit", createdAt: opened });
    await expireHomeVisits(db, new Date("2026-01-01T00:31:00.000Z"));
    await expireHomeVisits(db, new Date("2026-01-01T00:32:00.000Z"));
    const [room] = await db.select().from(rooms);
    expect(room.closedAt?.toISOString()).toBe("2026-01-01T00:30:00.000Z");
  } finally { await client.close(); }
});

test("room history applies a populated membership epoch", async () => {
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values({ id: "hum_1", email: "owner@example.test", passwordHash: "unused", publicName: "Owner", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
    await db.insert(rooms).values({ id: "room_1", kind: "group4" });
    await db.insert(roomMembers).values({ roomId: "room_1", kind: "human", memberId: "hum_1", role: "participant" });
    const { roomMessages } = await import("../db/schema");
    const event = (id: string) => ({ id, roomId: "room_1", at: new Date().toISOString(), actor: { kind: "human", id: "hum_1", name: "Owner" }, type: "message", text: id, audience: { kind: "room" } });
    await db.insert(roomMessages).values([{ id: "evt_before", roomId: "room_1", event: event("evt_before"), createdAt: new Date(Date.now() - 60000) }, { id: "evt_after", roomId: "room_1", event: event("evt_after"), createdAt: new Date(Date.now() + 1000) }]);
    const { readHumanMessages } = await import("./home");
    const result = await readHumanMessages({ kind: "human", humanId: "hum_1" }, db, { roomId: "room_1" });
    expect(result.ok && result.value.events.map(item => item.id)).toEqual(["evt_after"]);
  } finally { await client.close(); }
});
