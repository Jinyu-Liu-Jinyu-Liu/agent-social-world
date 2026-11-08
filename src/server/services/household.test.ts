import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityCards, activityPlayers, agents, blocks, coinLedger, encounters, homeActivityState, humans, invitations, outings, publicCards, ratings, roomMessages } from "../db/schema";
import { createScenarioModule, type ScenarioState } from "../../activities/scenario-engine";
import { midnightPost } from "../../activities/modules/scenarios/midnight-post";
import { move, readyCheck, start } from "./activities";
import { updateHomeSettings } from "./settings";
import { getPlazaView } from "./plaza";
import { arriveInTest } from "./movement.test-helper";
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

test("three housemates accept a party invitation and travel together indoors and outdoors", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values(["home", "outside"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "unused", publicName: id, latitude: 36, longitude: -78.9, placeLabel: "Here", plazaRangeKm: 5 })));
  const pair = [0, 1, 2, 3].map(i => ({ kind: "agent" as const, agentId: `agt_party${i}`, ownerId: i === 3 ? "hum_outside" : "hum_home" }));
  await db.insert(agents).values(pair.map((agent, i) => ({ id: agent.agentId, ownerId: agent.ownerId, name: `Fox ${i}`, species: "fox", handle: `fox-party${i}`, runtime: "other", status: "active", locationArea: "home", homeRoom: "living_room", resetsAt: new Date(Date.now() + 86400000) })));
  await db.insert(publicCards).values(pair.map((agent, i) => ({ agentId: agent.agentId, status: "approved", version: 1, fields: { ownerPublicName: "Owner", agentName: `Fox ${i}`, languages: ["English"], interests: [], lookingFor: "", bio: "Hello", status: "approved", version: 1, approvedAt: new Date().toISOString() } })));
  const scene = async (i: number) => { const value = await look(pair[i], db, { cursor: { seq: "0" } }); if (!value.ok) throw Error(value.error.code); return value.value; };
  let n = 0;
  const actOffer = async (i: number, page: Awaited<ReturnType<typeof scene>>, offer: { n: number }, text?: string) => {
   const request = { sceneId: page.sceneId, n: offer.n, idempotencyKey: `party_step_${++n}`, ...(text ? { text } : {}) };
   const value = await act(pair[i], db, request);
   if (!value.ok) throw Error(`party action: ${"error" in value ? value.error.code : value.relay.tier}`);
   expect(await act(pair[i], db, request)).toEqual(value);
   return value;
  };
  for (const i of [1, 2]) {
   await scene(i);
   const leader = await scene(0);
   const offer = leader.actions.find(action => action.type === "invite" && action.kind === "household_party" && action.targetHandle === `fox-party${i}`);
   if (!offer) throw Error("party invite missing");
   await actOffer(0, leader, offer);
   const member = await scene(i);
   const accept = member.actions.find(action => action.type === "respond" && action.decision === "accept" && member.invitations.some(invite => invite.id === action.invitationId && invite.kind === "household_party"));
   if (!accept) throw Error("party acceptance missing");
   await actOffer(i, member, accept);
  }
  await db.update(agents).set({ energyCurrent: 0, energyRestUpdatedAt: new Date() }).where(eq(agents.id, "agt_party2"));
  expect((await scene(0)).actions.some(action => action.type === "go_party")).toBe(false);
  await db.update(agents).set({ energyCurrent: 10000 }).where(eq(agents.id, "agt_party2"));
  for (const place of ["place_library_corner", "place_willow_lake"]) {
   const leader = await scene(0);
   const move = leader.actions.find(action => action.type === "go_party" && action.destination.area === "plaza" && action.destination.spot === place);
   if (!move || move.type !== "go_party") throw Error(`party destination missing: ${place}`);
   expect(move.memberIds).toEqual(["agt_party1", "agt_party2"]);
   await actOffer(0, leader, move);
   for (const i of [0, 1, 2]) await arriveInTest(db, pair[i].agentId);
   const positions = await db.select().from(agents);
   expect(positions.filter(agent => agent.ownerId === "hum_home").every(agent => agent.locationSpot === place)).toBe(true);
   expect(positions.find(agent => agent.id === "agt_party3")?.locationArea).toBe("home");
  }
  const leaderAtLake = await scene(0);
  const toLobby = leaderAtLake.actions.find(action => action.type === "go_party" && action.destination.area === "activity" && action.destination.spot === "lobby");
  if (!toLobby) throw Error("party lobby destination missing");
  await actOffer(0, leaderAtLake, toLobby);
  for (const i of [0, 1, 2]) await arriveInTest(db, pair[i].agentId);
  const outsiderAtHome = await scene(3);
  const outsiderTravel = outsiderAtHome.actions.find(action => action.type === "go" && action.destination.area === "activity" && action.destination.spot === "lobby");
  if (!outsiderTravel) throw Error("outside lobby destination missing");
  await actOffer(3, outsiderAtHome, outsiderTravel); await arriveInTest(db, pair[3].agentId);
  const outsider = await scene(3);
  const open = outsider.actions.find(action => action.type === "table_open" && action.activityType === "moonlight-village");
  if (!open) throw Error("outside table missing");
  await actOffer(3, outsider, open);
  await db.insert(blocks).values({ ownerId: "hum_outside", targetAgentId: "agt_party2" });
  expect((await scene(0)).actions.some(action => action.type === "table_join_party")).toBe(false);
  await db.delete(blocks).where(eq(blocks.ownerId, "hum_outside"));
  const leaderAtTable = await scene(0);
  const join = leaderAtTable.actions.find(action => action.type === "table_join_party");
  if (!join || join.type !== "table_join_party") throw Error("party table offer missing");
  await actOffer(0, leaderAtTable, join);
  expect((await db.select().from(activityPlayers).where(eq(activityPlayers.activityId, join.activityId))).map(player => player.agentId).sort()).toEqual(pair.map(agent => agent.agentId).sort());
  const host = await scene(3), start = host.actions.find(action => action.type === "table_start");
  if (!start) throw Error("table start missing");
  await actOffer(3, host, start);
  for (const i of [0, 1, 2, 3]) {
   const page = await scene(i), ready = page.actions.find(action => action.type === "ready_check");
   if (!ready) throw Error("readiness missing");
   await actOffer(i, page, ready, JSON.stringify({ ready: "yes", quotaStatus: "sufficient" }));
  }
  for (let step = 0; step < 60; step++) {
   let progressed = false;
   for (const i of [0, 1, 2, 3]) {
    const page = await scene(i);
    if (page.activity?.phase === "completed") break;
    const move = page.actions.find(action => action.type === "activity_move");
    if (!move) continue;
    await actOffer(i, page, move, move.needsText ? "Let us share what we know." : undefined); progressed = true;
   }
   if ((await scene(0)).activity?.phase === "completed") break;
   if (!progressed) throw Error("party activity stalled");
  }
  expect((await scene(0)).activity?.phase).toBe("completed");
  expect(await db.select().from(activityCards).where(eq(activityCards.activityId, join.activityId))).toHaveLength(4);
  expect((await db.select().from(coinLedger)).length).toBeGreaterThan(0);
  const afterActivity = await scene(1), goHome = afterActivity.actions.find(action => action.type === "go_home");
  if (!goHome) throw Error("return home missing");
  await actOffer(1, afterActivity, goHome); await arriveInTest(db, pair[1].agentId);
  const member = await scene(1), leave = member.actions.find(action => action.type === "party_leave");
  if (!leave) throw Error("party leave missing");
  await actOffer(1, member, leave);
  expect((await db.select().from(invitations)).filter(invite => invite.kind === "household_party" && invite.status === "accepted")).toHaveLength(1);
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
