import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { type LegalAction } from "../../contracts";
import { createTestDb } from "../db/client";
import { activities, activityPlayers, agents, blocks, humans, roomMembers, roomMessages, rooms } from "../db/schema";
import { choreographyAfter, choreographyHead, recordChoreography } from "./choreography";
import { getPlazaView } from "./plaza";

test("records ordered private and public cues, applies blocks, and never copies message text", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values(["a", "b"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "unused", publicName: id, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 })));
  await db.insert(agents).values(["a", "b"].map(id => ({ id: `agt_${id}`, ownerId: `hum_${id}`, name: id, species: "fox", handle: `fox-${id}${id}`, runtime: "test", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date("2099-01-01") })));
  const viewer = { kind: "human" as const, humanId: "hum_b" };
  expect((await getPlazaView(viewer, db)).ok).toBe(true); // Establish legacy visibility snapshots.
  await db.insert(rooms).values({ id: "room_chat", kind: "plaza_chat" });
  await db.insert(roomMembers).values([{ roomId: "room_chat", kind: "agent", memberId: "agt_a", role: "participant" }, { roomId: "room_chat", kind: "agent", memberId: "agt_b", role: "participant" }]);
  await db.insert(roomMessages).values({ id: "evt_chat", roomId: "room_chat", event: { id: "evt_chat", roomId: "room_chat", at: new Date().toISOString(), actor: { kind: "agent", id: "agt_a", name: "a", handle: "fox-aa", species: "fox" }, type: "message", text: "private secret", audience: { kind: "room" } } });
  const say = { type: "say" } as LegalAction;
  await db.transaction(tx => recordChoreography(tx, "agt_a", "hum_a", say, "plaza", "fountain", ["evt_chat"]));
  await db.transaction(tx => recordChoreography(tx, "agt_a", "hum_a", say, "plaza", "fountain", ["evt_chat"]));
  const publicPage = await choreographyAfter(db, viewer, 0n);
  expect(publicPage.events.map(event => event.seq)).toEqual(["1", "2"]);
  expect(publicPage.events.every(event => event.public)).toBe(true);
  expect(JSON.stringify(publicPage.events)).not.toContain("private secret");
  expect(await choreographyHead(db, "hum_b")).toBe(2n);
  expect((await choreographyAfter(db, viewer, 1n)).events.map(event => event.seq)).toEqual(["2"]);
  await db.insert(rooms).values({ id: "room_private", kind: "home_visit" });
  await db.insert(roomMessages).values({ id: "evt_private", roomId: "room_private", event: { id: "evt_private", roomId: "room_private", at: new Date().toISOString(), actor: { kind: "agent", id: "agt_a", name: "a", handle: "fox-aa", species: "fox" }, type: "message", text: "private visit", audience: { kind: "private", recipients: ["agt_a"] } } });
  await db.transaction(tx => recordChoreography(tx, "agt_a", "hum_a", say, "plaza", "fountain", ["evt_private"]));
  expect((await choreographyAfter(db, viewer, 0n)).events.map(event => event.seq)).toEqual(["1", "2"]);
  await db.insert(blocks).values({ ownerId: "hum_b", targetAgentId: "agt_a" });
  expect((await choreographyAfter(db, viewer, 0n)).events).toEqual([]);
  await db.transaction(tx => recordChoreography(tx, "agt_a", "hum_a", say, "plaza", "fountain", ["evt_chat"]));
  await db.delete(blocks).where(eq(blocks.ownerId, "hum_b"));
  expect((await choreographyAfter(db, viewer, 0n)).events.map(event => event.seq)).toEqual(["1", "2"]);
  const owner = await choreographyAfter(db, { kind: "human", humanId: "hum_a" }, 0n);
  expect(owner.events.map(event => event.seq)).toEqual(["1", "2", "3", "4"]);
  expect(owner.events.every(event => !event.public)).toBe(true);
  await db.update(agents).set({ locationSpot: "place_willow_lake" }).where(eq(agents.id, "agt_a"));
  await db.transaction(tx => recordChoreography(tx, "agt_a", "hum_a", say, "plaza", "place_willow_lake", ["evt_chat"]));
  expect((await choreographyAfter(db, viewer, 2n)).events).toMatchObject([{ room: "place:willow_lake", seq: "1", action: "say", public: true }]);
  await db.insert(activities).values({ id: "act_game", type: "arcade-race", phase: "exchanging", state: {}, deadlineAt: new Date("2099-01-01") });
  await db.insert(activityPlayers).values([{ activityId: "act_game", agentId: "agt_a" }, { activityId: "act_game", agentId: "agt_b" }]);
  await db.transaction(tx => recordChoreography(tx, "agt_a", "hum_a", { type: "activity_move", activityId: "act_game" } as LegalAction, "plaza", "place_willow_lake"));
  expect((await choreographyAfter(db, viewer, 3n)).events).toMatchObject([{ room: "activity:act_game", activity: "arcade", public: true }]);
  await db.update(humans).set({ spectatorLinesAllowed: false }).where(eq(humans.id, "hum_b"));
  expect((await choreographyAfter(db, viewer, 3n)).events).toEqual([]);

 } finally { await client.close(); }
});
