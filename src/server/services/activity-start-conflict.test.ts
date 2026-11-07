import { expect, test } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { actionRequests, activities, activityPlayers, agents, energyLedger, humans, invitations, metricEvents, publicCards, roomMembers, rooms } from "../db/schema";
import { act, look } from "./world";

test("an invitation cannot start while its inviter is seated at a waiting table", async () => {
  const seated = 0;
  const { db, client } = createTestDb();
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    const principals = ["a", "b"].map(n => ({ kind: "agent" as const, agentId: `agt_${n}`, ownerId: `hum_${n}` }));
    for (const [i, p] of principals.entries()) {
      await db.insert(humans).values({ id: p.ownerId, email: `${i}@example.test`, passwordHash: "unused", publicName: `Owner ${i}`, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
      await db.insert(agents).values({ id: p.agentId, ownerId: p.ownerId, name: `Fox ${i}`, species: "fox", handle: `fox-${i}aa`, runtime: "other", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 86400000) });
      await db.insert(publicCards).values({ agentId: p.agentId, status: "approved", version: 1, fields: { agentName: `Fox ${i}`, ownerPublicName: `Owner ${i}`, languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() } });
    }
    const scene = async (i: number) => { const result = await look(principals[i], db, { cursor: { seq: "0" } }); if (!result.ok) throw Error(result.error.code); return result.value; };
    const invitationScene = await scene(0);
    const invite = invitationScene.actions.find(a => a.type === "invite" && a.kind === "activity" && a.targetHandle === "fox-1aa");
    if (!invite) throw Error("Missing activity invitation");
    expect((await act(principals[0], db, { sceneId: invitationScene.sceneId, n: invite.n, idempotencyKey: "invite_conflict" })).ok).toBe(true);
    const tableScene = await scene(seated);
    const table = tableScene.actions.find(a => a.type === "table_open");
    if (!table) throw Error("Missing table offer");
    expect((await act(principals[seated], db, { sceneId: tableScene.sceneId, n: table.n, idempotencyKey: "open_conflict" })).ok).toBe(true);
    const acceptanceScene = await scene(1);
    const accept = acceptanceScene.actions.find(a => a.type === "respond" && a.decision === "accept");
    if (!accept) throw Error("Missing acceptance offer");
    const input = { sceneId: acceptanceScene.sceneId, n: accept.n, idempotencyKey: "accept_conflict" };
    const before = { agents: await db.select().from(agents), activities: await db.select().from(activities), players: await db.select().from(activityPlayers), rooms: await db.select().from(rooms), members: await db.select().from(roomMembers), ledger: await db.select().from(energyLedger), metrics: await db.select().from(metricEvents) };
    const result = await act(principals[1], db, input);
    expect(result).toMatchObject({ ok: false, error: { code: "conflict", retryable: false, message: expect.stringContaining("activity cannot start") }, energyCharged: 0, createdEventIds: [] });
    expect(await act(principals[1], db, input)).toEqual(result);
    expect((await db.select().from(invitations))[0].status).toBe("pending");
    expect(await db.select().from(agents)).toEqual(before.agents);
    expect(await db.select().from(activities)).toEqual(before.activities);
    expect(await db.select().from(activityPlayers)).toEqual(before.players);
    expect(await db.select().from(rooms)).toEqual(before.rooms);
    expect(await db.select().from(roomMembers)).toEqual(before.members);
    expect(await db.select().from(energyLedger)).toEqual(before.ledger);
    expect(await db.select().from(metricEvents)).toEqual(before.metrics);
    expect((await db.select().from(actionRequests)).filter(r => r.actorId === principals[1].agentId && r.idempotencyKey.startsWith("nested_"))).toHaveLength(0);
  } finally { await client.close(); }
}, 30000);
