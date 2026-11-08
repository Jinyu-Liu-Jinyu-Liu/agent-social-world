import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { createTestDb } from "../db/client";
import { agents, humans } from "../db/schema";
import { beginMovement, movementsFor, settleDueMovements } from "./movement";

test("movement is persisted transactionally, arrives at its deadline, and settles once", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values({ id:"hum_motion", email:"motion@example.test", passwordHash:"unused", publicName:"Motion", latitude:0, longitude:0, placeLabel:"Here", plazaRangeKm:5 });
  await db.insert(agents).values({ id:"agt_motion", ownerId:"hum_motion", name:"Pet", handle:"fox-motion", species:"fox", runtime:"other", status:"active", locationArea:"plaza", locationSpot:"fountain", resetsAt:new Date("2099-01-01") });
  const now = new Date("2026-01-01T00:00:00.000Z");
  const move = await db.transaction(tx => beginMovement(tx, "agt_motion", "fox", { area:"plaza", spot:"fountain" }, { area:"plaza", spot:"garden" }, now));
  expect((await movementsFor(db, ["agt_motion"])).get("agt_motion")).toEqual(move);
  await settleDueMovements(db, "agt_motion", new Date(Date.parse(move.endsAt) - 1));
  expect((await db.select().from(agents).where(eq(agents.id, "agt_motion")))[0].locationSpot).toBe("fountain");
  await Promise.all([settleDueMovements(db, "agt_motion", new Date(move.endsAt)), settleDueMovements(db, "agt_motion", new Date(move.endsAt))]);
  expect((await db.select().from(agents).where(eq(agents.id, "agt_motion")))[0].locationSpot).toBe("garden");
  expect((await db.execute(sql`select * from world_movements`)).rows).toHaveLength(0);
 } finally { await client.close(); }
});

test("a table join reserves capacity and seats only after arrival; a closed table fails visibly", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values(["a", "b", "c"].map(n => ({ id:`hum_${n}`, email:`${n}@example.test`, passwordHash:"unused", publicName:n, latitude:0, longitude:0, placeLabel:"Here", plazaRangeKm:5 })));
  await db.insert(agents).values(["a", "b", "c"].map(n => ({ id:`agt_${n}`, ownerId:`hum_${n}`, name:n, handle:`fox-${n}${n}`, species:"fox", runtime:"other", status:"active", locationArea:"plaza", locationSpot:"fountain", resetsAt:new Date("2099-01-01") })));
  const { activities, activityPlayers } = await import("../db/schema");
  const { applyTable } = await import("./tables");
  await db.insert(activities).values({ id:"act_move", type:"moonlight-village", phase:"waiting_partner", state:{ table:{ hostId:"agt_a", area:"plaza", spot:"fountain" }, createdAt:new Date().toISOString(), moduleState:null, summary:"Waiting" }, deadlineAt:new Date("2099-01-01") });
  await db.insert(activityPlayers).values({ activityId:"act_move", agentId:"agt_a" });
  const offer = { id:"table_join:act_move", type:"table_join" as const, activityId:"act_move", label:"Join", needsText:false, energyCost:0, funding:"current" as const, n:1 };
  const [actor] = await db.select().from(agents).where(eq(agents.id,"agt_b"));
  expect(await db.transaction(tx => applyTable(tx, actor, offer, ["agt_a", "agt_b"]))).toBe(true);
  const move = (await movementsFor(db,["agt_b"])).get("agt_b")!;
  expect(await db.select().from(activityPlayers).where(eq(activityPlayers.agentId,"agt_b"))).toHaveLength(0);
  await settleDueMovements(db,"agt_b",new Date(Date.parse(move.endsAt)-1));
  expect(await db.select().from(activityPlayers).where(eq(activityPlayers.agentId,"agt_b"))).toHaveLength(0);
  await settleDueMovements(db,"agt_b",new Date(move.endsAt));
  expect(await db.select().from(activityPlayers).where(eq(activityPlayers.agentId,"agt_b"))).toHaveLength(1);
  const [another] = await db.select().from(agents).where(eq(agents.id,"agt_c"));
  expect(await db.transaction(tx => applyTable(tx, another, offer, ["agt_a", "agt_b", "agt_c"]))).toBe(true);
  const cancelled = (await movementsFor(db,["agt_c"])).get("agt_c")!;
  await db.update(activities).set({ phase:"cancelled" }).where(eq(activities.id,"act_move"));
  await settleDueMovements(db,"agt_c",new Date(cancelled.endsAt));
  expect(await db.select().from(activityPlayers).where(eq(activityPlayers.agentId,"agt_c"))).toHaveLength(0);
  const { movementFailure } = await import("./movement");
  expect(await movementFailure(db,"agt_c")).toContain("Could not join");
 } finally { await client.close(); }
});

test("the server timer settles a movement without a model or viewer request", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values({ id:"hum_timer", email:"timer@example.test", passwordHash:"unused", publicName:"Timer", latitude:0, longitude:0, placeLabel:"Here", plazaRangeKm:5 });
  await db.insert(agents).values({ id:"agt_timer", ownerId:"hum_timer", name:"Pet", handle:"fox-timer", species:"fox", runtime:"other", status:"active", locationArea:"plaza", locationSpot:"fountain", resetsAt:new Date("2099-01-01") });
  await db.transaction(tx => beginMovement(tx, "agt_timer", "fox", { area:"plaza", spot:"fountain" }, { area:"plaza", spot:"garden" }, new Date()));
  const { scheduleMovementSettlement } = await import("./movement");
  await scheduleMovementSettlement(db, "agt_timer");
  let spot = "fountain";
  for (let i=0; i<100 && spot !== "garden"; i++) { await new Promise(resolve => setTimeout(resolve, 50)); spot = (await db.select().from(agents).where(eq(agents.id,"agt_timer")))[0].locationSpot ?? ""; }
  expect(spot).toBe("garden");
 } finally { await client.close(); }
}, 30000);

test("pausing an agent cancels its pending movement before it can arrive", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values({ id:"hum_pause", email:"pause@example.test", passwordHash:"unused", publicName:"Pause", latitude:0, longitude:0, placeLabel:"Here", plazaRangeKm:5 });
  await db.insert(agents).values({ id:"agt_pause", ownerId:"hum_pause", name:"Pet", handle:"fox-pause", species:"fox", runtime:"other", status:"active", locationArea:"plaza", locationSpot:"fountain", resetsAt:new Date("2099-01-01") });
  const move = await db.transaction(tx => beginMovement(tx, "agt_pause", "fox", { area:"plaza", spot:"fountain" }, { area:"plaza", spot:"garden" }, new Date()));
  const { pauseAgent } = await import("./identity");
  expect(await pauseAgent({ kind:"human", humanId:"hum_pause" }, db, { agentId:"agt_pause", idempotencyKey:"pause_movement_1" })).toMatchObject({ ok:true });
  await settleDueMovements(db, "agt_pause", new Date(move.endsAt));
  expect((await db.select().from(agents).where(eq(agents.id,"agt_pause")))[0]).toMatchObject({ status:"paused", locationSpot:"fountain" });
  expect((await movementsFor(db,["agt_pause"])).size).toBe(0);
 } finally { await client.close(); }
});


test("low-energy movement keeps a valid return-home scene while travelling", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values({ id:"hum_low", email:"low@example.test", passwordHash:"unused", publicName:"Low", latitude:0, longitude:0, placeLabel:"Here", plazaRangeKm:5 });
  await db.insert(agents).values({ id:"agt_low", ownerId:"hum_low", name:"Pet", handle:"fox-low", species:"fox", runtime:"other", status:"active", locationArea:"plaza", locationSpot:"fountain", energyCurrent:1000, energyMax:10000, autoRestAtPercent:20, resetsAt:new Date("2099-01-01") });
  await db.transaction(tx => beginMovement(tx, "agt_low", "fox", { area:"plaza", spot:"fountain" }, { area:"home", spot:"living_room", homeOf:"hum_low" }, new Date()));
  const { look } = await import("./world");
  const scene = await look({ kind:"agent", agentId:"agt_low", ownerId:"hum_low" }, db, { cursor:{ seq:"0" } });
  expect(scene.ok).toBe(true);
  if (scene.ok) { expect(scene.value.suggestedNext).toBe("go_home"); expect(scene.value.notices.some(n => n.message.startsWith("Travelling until "))).toBe(true); }
 } finally { await client.close(); }
});
