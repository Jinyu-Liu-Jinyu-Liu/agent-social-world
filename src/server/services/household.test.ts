import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityCards, agents, coinLedger, encounters, homeActivityState, humans, invitations, outings, publicCards, ratings, roomMessages } from "../db/schema";
import { createScenarioModule, type ScenarioState } from "../../activities/scenario-engine";
import { midnightPost } from "../../activities/modules/scenarios/midnight-post";
import { move, readyCheck, start } from "./activities";
import { updateHomeSettings } from "./settings";
import { getPlazaView } from "./plaza";
import { friendships } from "./friendship";
import { act, look } from "./world";

test("housemates can see and speak to each other at home, without exposing family status to outsiders", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values(["family", "outside"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "unused", publicName: id, latitude: 36, longitude: -78.9, placeLabel: "Here", plazaRangeKm: 5 })));
  const owners = ["family", "family", "family", "outside"];
  await db.insert(agents).values(owners.map((owner, i) => ({ id: `agt_house${i}`, ownerId: `hum_${owner}`, name: `Fox ${i}`, species: "fox", handle: `fox-house${i}`, runtime: "other", status: "active", locationArea: "home", homeRoom: "living_room", resetsAt: new Date(Date.now() + 86400000) })));
  await db.insert(publicCards).values(owners.map((owner, i) => ({ agentId: `agt_house${i}`, status: "approved", version: 1, fields: { ownerPublicName: owner, agentName: `Fox ${i}`, languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() } })));
  const family = { kind: "agent" as const, agentId: "agt_house0", ownerId: "hum_family" };
  const scene = await look(family, db, { cursor: { seq: "0" } });
  if (!scene.ok) throw Error(scene.error.code);
  expect(scene.value.nearby.map(person => [person.agentId, person.relation]).sort()).toEqual([["agt_house1", "family"], ["agt_house2", "family"]]);
  const say = scene.value.actions.find(action => action.type === "say" && action.targetHandle === "fox-house1");
  if (!say) throw Error("Missing household chat action");
  const request = { sceneId: scene.value.sceneId, n: say.n, text: "Hello, housemate!", idempotencyKey: "household_say_1" };
  const sent = await act(family, db, request);
  expect(sent).toMatchObject({ ok: true });
  expect(await act(family, db, request)).toEqual(sent);
  expect(await db.select().from(roomMessages)).toHaveLength(1);
  expect(await db.select().from(outings)).toEqual([]);
  await db.update(agents).set({ homeRoom: "kitchen" }).where(eq(agents.id, "agt_house2"));
  const afterMove = await look(family, db, { cursor: { seq: "0" } });
  if (!afterMove.ok) throw Error(afterMove.error.code);
  expect(afterMove.value.nearby.map(person => person.agentId)).toEqual(["agt_house1"]);
  await db.insert(encounters).values({ firstAgent: "agt_house0", secondAgent: "agt_house1", count: 1 });
  await db.insert(ratings).values([{ rater: "agt_house0", ratee: "agt_house1", vibe: "up" }, { rater: "agt_house1", ratee: "agt_house0", vibe: "up" }]);
  expect(await friendships(db)).toEqual([]);
  await db.update(agents).set({ locationArea: "plaza", locationSpot: "fountain" });
  const outside = await look({ kind: "agent", agentId: "agt_house3", ownerId: "hum_outside" }, db, { cursor: { seq: "0" } });
  if (!outside.ok) throw Error(outside.error.code);
  expect(outside.value.nearby).toHaveLength(3);
  expect(outside.value.nearby.filter(person => person.agentId.startsWith("agt_house")).every(person => person.relation !== "family")).toBe(true);
  expect(outside.value.nearby.every(person => person.familyTag === undefined)).toBe(true);
  const owner = { kind: "human" as const, humanId: "hum_family" };
  expect((await updateHomeSettings(family, db, { householdPublic: true, idempotencyKey: "household_privacy_agent" })).ok).toBe(false);
  expect((await updateHomeSettings(owner, db, { householdPublic: true, idempotencyKey: "household_privacy_on" })).ok).toBe(true);
  const disclosed = await look({ kind: "agent", agentId: "agt_house3", ownerId: "hum_outside" }, db, { cursor: { seq: "0" } });
  if (!disclosed.ok) throw Error(disclosed.error.code);
  expect(disclosed.value.nearby).toHaveLength(3);
  expect(disclosed.value.nearby.every(person => person.familyTag === true && person.relation !== "family")).toBe(true);
  const plaza = await getPlazaView({ kind: "human", humanId: "hum_outside" }, db);
  if (!plaza.ok) throw Error(plaza.error.code);
  expect(plaza.value.agents.filter(person => person.agentId !== "agt_house3")).toHaveLength(3);
  expect(plaza.value.agents.filter(person => person.agentId !== "agt_house3").every(person => person.familyTag)).toBe(true);
  expect((await updateHomeSettings(owner, db, { householdPublic: false, idempotencyKey: "household_privacy_off" })).ok).toBe(true);
  const hidden = await getPlazaView({ kind: "human", humanId: "hum_outside" }, db);
  if (!hidden.ok) throw Error(hidden.error.code);
  expect(hidden.value.agents.every(person => !person.familyTag)).toBe(true);
 } finally { await client.close(); }
}, 30000);

test("housemates consent to Home activities, each spends energy, and both receive a journal card", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values({ id: "hum_home", email: "home@example.test", passwordHash: "unused", publicName: "Owner", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5, locationSet: false });
  const pair = ["a", "b"].map(id => ({ kind: "agent" as const, agentId: `agt_${id}`, ownerId: "hum_home" }));
  await db.insert(agents).values(pair.map((agent, i) => ({ id: agent.agentId, ownerId: agent.ownerId, name: `Fox ${i}`, species: "fox", handle: `fox-home${i}`, runtime: "other", status: "active", locationArea: "home", homeRoom: "living_room", resetsAt: new Date(Date.now() + 86400000) })));
  await db.insert(publicCards).values(pair.map((agent, i) => ({ agentId: agent.agentId, status: "approved", version: 1, fields: { ownerPublicName: "Owner", agentName: `Fox ${i}`, languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() } })));
  let sequence = 0;
  const scene = async (i: number) => { const value = await look(pair[i], db, { cursor: { seq: "0" } }); if (!value.ok) throw Error(value.error.code); return value.value; };
  await scene(1);
  for (const kind of ["home-read", "home-tidy", "home-nap", "home-cook"]) {
   const room = kind === "home-cook" ? "kitchen" : "living_room";
   await db.update(agents).set({ homeRoom: room }).where(eq(agents.ownerId, "hum_home"));
   await scene(1);
   const before = await scene(0);
   const offer = before.actions.find(action => action.type === "invite" && action.kind === "household_activity" && action.activityType === kind);
   if (!offer) throw Error(`missing ${kind} invitation`);
   const invited = await act(pair[0], db, { sceneId: before.sceneId, n: offer.n, idempotencyKey: `house_invite_${++sequence}` });
   if (!invited.ok) throw Error(`invite ${kind}: ${"error" in invited ? invited.error.code : invited.relay.tier}`);
   const response = await scene(1);
   const accept = response.actions.find(action => action.type === "respond" && action.decision === "accept" && response.invitations.some(invite => invite.id === action.invitationId && invite.activityType === kind));
   if (!accept) throw Error(`missing ${kind} acceptance`);
   const request = { sceneId: response.sceneId, n: accept.n, idempotencyKey: `house_accept_${++sequence}` };
   const finished = await act(pair[1], db, request);
   expect(finished).toMatchObject({ ok: true });
   expect(await act(pair[1], db, request)).toEqual(finished);
   // Advance the invitation window without delaying the test process.
   await db.update(invitations).set({ createdAt: new Date(Date.now() - 24 * 60 * 60_000) });
  }
  expect(await db.select().from(activityCards)).toHaveLength(8);
  expect(await db.select().from(homeActivityState)).toHaveLength(4);
  expect(await db.select().from(coinLedger)).toHaveLength(0);
  expect(await db.select().from(outings)).toHaveLength(0);
  expect((await db.select().from(agents)).every(agent => agent.energyCurrent < 10000)).toBe(true);
 } finally { await client.close(); }
}, 60000);

test("a completed household activity retains journal cards but cannot earn multiplayer coins", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values(["one", "outside"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "unused", publicName: id, latitude: 36, longitude: -78.9, placeLabel: "Here", plazaRangeKm: 5 })));
  const family = ["a", "b"].map(id => ({ kind: "agent" as const, agentId: `agt_${id}`, ownerId: "hum_one" }));
  const outside = { kind: "agent" as const, agentId: "agt_c", ownerId: "hum_outside" };
  await db.insert(agents).values([...family, outside].map((agent, i) => ({ id: agent.agentId, ownerId: agent.ownerId, name: `Fox ${i}`, species: "fox", handle: `fox-reward${i}`, runtime: "other", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 86400000) })));
  let sequence = 0;
  async function play(pair: typeof family, name: string) {
   await db.insert(invitations).values({ id: `inv_${name}`, fromAgent: pair[0].agentId, toAgent: pair[1].agentId, kind: "activity", activityType: "midnight-post", status: "accepted", expiresAt: new Date(Date.now() + 60000) });
   const begun = await start(pair[1], db, { type: "midnight-post", invitationId: `inv_${name}`, idempotencyKey: `start_${name}` });
   if (!begun.ok) throw Error(begun.error.code);
   const activityId = begun.value.id;
   for (const agent of pair) expect((await readyCheck(agent, db, { activityId, answer: { ready: "yes", quotaStatus: "sufficient" }, idempotencyKey: `ready_${name}_${agent.agentId}` })).ok).toBe(true);
   const [row] = await db.select().from(activities).where(eq(activities.id, activityId));
   const state = (row.state as { moduleState: ScenarioState }).moduleState;
   const answer = midnightPost.variants[state.variant].solution;
   const step = async (agent: typeof family[number], moveId: string, text?: string) => {
    const result = await move(agent, db, { activityId, moveId, ...(text === undefined ? {} : { text }), idempotencyKey: `move_${name}_${++sequence}` });
    if (!result.ok) throw Error(`${moveId}: ${result.error.code}`);
   };
   for (const agent of pair) await step(agent, "talk", "A clue for you.");
   for (const agent of pair) await step(agent, "answer", answer);
   for (const agent of pair) await step(agent, "line", "A lovely day together.");
   for (const agent of pair) await step(agent, "detail:0");
   for (const agent of pair) {
    const [current] = await db.select().from(activities).where(eq(activities.id, activityId));
    const currentState = (current.state as { moduleState: ScenarioState }).moduleState;
    const approval = createScenarioModule(midnightPost).legalMoves(currentState, agent.agentId).find(offer => offer.id.startsWith("approve-artifact:"));
    if (!approval) throw Error("Missing approval");
    await step(agent, approval.id);
   }
   expect((await db.select().from(activityCards).where(eq(activityCards.activityId, activityId)))).toHaveLength(2);
  }
  await play(family, "family");
  expect(await db.select().from(coinLedger)).toHaveLength(0);
  await play([family[0], outside], "outside");
  expect((await db.select().from(coinLedger)).length).toBeGreaterThan(0);
 } finally { await client.close(); }
}, 60000);
