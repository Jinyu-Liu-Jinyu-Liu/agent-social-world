import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, test } from "vitest";
import { agents, humans, sceneSlots, soloSessions, worldMovements } from "../db/schema";
import { createTestDb } from "../db/client";
import { reconcileSceneSlots } from "./scene-slots";
import { plazaCellSpace } from "../../components/human/personal-space";
import { getPlazaView } from "./plaza";

const location = { area:"plaza", spot:"fountain" } as const;
test("persistent slots survive arrivals, departures, movement and viewer order", async () => {
 const { client, db } = createTestDb();
 try {
  await migrate(db, { migrationsFolder:"./src/server/db/migrations" });
  const humansData=Array.from({length:12},(_,i)=>({id:`hum_slot${i}`,email:`slot${i}@example.test`,passwordHash:"unused",publicName:`Person ${i}`,latitude:36,longitude:-78.9,placeLabel:"Durham",plazaRangeKm:5}));
  await db.insert(humans).values(humansData);
  let previous = new Map<string, { spot:string; slot:number }>();
  for (let i=0;i<12;i++) {
   await db.insert(agents).values({id:`agt_slot${i}`,ownerId:`hum_slot${i}`,name:`Agent ${i}`,species:"frog",handle:`frog-s${i}`,runtime:"test",status:"active",locationArea:"plaza",locationSpot:"fountain",resetsAt:new Date("2099-01-01")});
   const next=await reconcileSceneSlots(db);
   for (const [id, assignment] of previous) expect(next.get(id)).toEqual(assignment);
   expect(new Set([...next.values()].map(item=>item.slot)).size).toBe(i+1);
   expect(new Set([...next.values()].map(item=>item.worldCell)).size).toBe(i+1);
   const cells=[...next.values()].map(item=>plazaCellSpace("",item.worldCell));
   for (const [index,a] of cells.entries()) for (const b of cells.slice(index+1)) expect(Math.abs(a.x-b.x)*10 >= a.cellWidth-.001 || Math.abs(a.y-b.y)*5.625 >= a.cellHeight-.001).toBe(true);
   previous=next;
  }
  const [concurrentA, concurrentB] = await Promise.all([reconcileSceneSlots(db), reconcileSceneSlots(db)]);
  expect([...concurrentA]).toEqual([...concurrentB]);
  const view = async (id:string) => { const result=await getPlazaView({kind:"human",humanId:id},db,{visualSlots:true}); if (!result.ok) throw Error(result.error.code); return new Map(result.value.agents.map(agent=>[agent.agentId,agent.visualSlot])); };
  await db.insert(worldMovements).values({agentId:"agt_slot0",startedAt:new Date("2098-01-01"),endsAt:new Date("2099-01-01"),destination:{area:"home",spot:"kitchen",homeOf:"hum_slot0"},path:[{x:48,y:78,z:0,phase:"walk"},{x:8,y:91,z:0,phase:"walk"}]});
  const homebound=await getPlazaView({kind:"human",humanId:"hum_slot0"},db,{visualSlots:true});
  expect(homebound.ok && homebound.value.agents.find(agent=>agent.agentId==="agt_slot0")?.visualSlot).toBeUndefined();
  expect(homebound.ok && homebound.value.agents.find(agent=>agent.agentId==="agt_slot0")?.worldCell).toBeUndefined();
  await db.delete(worldMovements).where(eq(worldMovements.agentId,"agt_slot0"));
  previous=await reconcileSceneSlots(db);
  const legacy=await getPlazaView({kind:"human",humanId:"hum_slot0"},db);
  expect(legacy.ok && legacy.value.agents.every(agent=>!("visualSlot" in agent))).toBe(true);
  const first=await view("hum_slot0"), second=await view("hum_slot1");
  expect(first.size).toBe(12); expect(second.size).toBe(12);
  for (const [id,assignment] of previous) { expect(first.get(id)).toBe(assignment.slot); expect(second.get(id)).toBe(assignment.slot); }
  await db.update(agents).set({status:"paused"}).where(eq(agents.id,"agt_slot3"));
  const afterDeparture=await reconcileSceneSlots(db);
  expect(afterDeparture.has("agt_slot3")).toBe(false);
  for (const [id,assignment] of previous) if (id!=="agt_slot3") expect(afterDeparture.get(id)).toEqual(assignment);
  await db.update(agents).set({status:"active"}).where(eq(agents.id,"agt_slot3"));
  const afterReturn=await reconcileSceneSlots(db);
  for (const [id,assignment] of afterDeparture) expect(afterReturn.get(id)).toEqual(assignment);
  expect(afterReturn.size).toBe(12);
  await db.update(agents).set({status:"paused"}).where(eq(agents.id,"agt_slot3"));
  await db.update(agents).set({locationSpot:"garden"}).where(eq(agents.id,"agt_slot4"));
  const afterMove=await reconcileSceneSlots(db);
  expect(afterMove.get("agt_slot4")?.spot).toBe("plaza:garden");
  expect(new Set([...afterMove.values()].map(item=>item.worldCell)).size).toBe(afterMove.size);
  for (const [id,assignment] of afterDeparture) if (id!=="agt_slot4") expect(afterMove.get(id)).toEqual(assignment);
  await db.insert(worldMovements).values({agentId:"agt_slot5",startedAt:new Date("2098-01-01"),endsAt:new Date("2099-01-01"),destination:location,path:[]});
  expect((await reconcileSceneSlots(db)).get("agt_slot5")).toEqual(afterMove.get("agt_slot5"));
  await db.insert(soloSessions).values({agentId:"agt_slot6",activity:"quest:test",step:0});
  const away=await reconcileSceneSlots(db); expect(away.has("agt_slot6")).toBe(false);
  for (const [id,assignment] of afterMove) if (id!=="agt_slot6") expect(away.get(id)).toEqual(assignment);
  await db.delete(soloSessions).where(eq(soloSessions.agentId,"agt_slot6"));
  const returned=await reconcileSceneSlots(db);
  for (const [id,assignment] of away) expect(returned.get(id)).toEqual(assignment);
  expect(await db.select().from(sceneSlots)).toHaveLength(11);
  await db.insert(agents).values(Array.from({length:28},(_,i)=>({id:`agt_crowd${i}`,ownerId:"hum_slot0",name:`Crowd ${i}`,species:"frog",handle:`frog-c${i}`,runtime:"test",status:"active",locationArea:"plaza",locationSpot:"fountain",resetsAt:new Date("2099-01-01")})));
  const crowd=await reconcileSceneSlots(db);
  for (const [id,assignment] of returned) expect(crowd.get(id)).toEqual(assignment);
  expect(crowd.size).toBe(39);
  expect(new Set([...crowd.values()].map(item=>item.worldCell)).size).toBe(39);
  expect([...crowd.values()].some(item=>item.worldCell>=32)).toBe(true);
  expect([...crowd.values()].some(item=>item.spot==="plaza:fountain" && item.slot>=32)).toBe(true);
 } finally { await client.close(); }
}, 120_000);

test("nearby distinct spots reserve distinct Plaza cells without moving existing agents", async () => {
 const {db,client}=createTestDb();
 try {
  await migrate(db,{migrationsFolder:"./src/server/db/migrations"});
  await db.insert(humans).values({id:"hum_near",email:"near@example.test",passwordHash:"unused",publicName:"Viewer",latitude:0,longitude:0,placeLabel:"Here",plazaRangeKm:5});
  await db.insert(agents).values([{id:"agt_near1",ownerId:"hum_near",name:"One",species:"frog",handle:"frog-n1",runtime:"test",status:"active",locationArea:"plaza",locationSpot:"place_library_corner",resetsAt:new Date("2099-01-01")},{id:"agt_near2",ownerId:"hum_near",name:"Two",species:"frog",handle:"frog-n2",runtime:"test",status:"active",locationArea:"plaza",locationSpot:"place_workshop",resetsAt:new Date("2099-01-01")}]);
  const slots=await reconcileSceneSlots(db), a=slots.get("agt_near1")!, b=slots.get("agt_near2")!;
  expect(a.worldCell).not.toBe(b.worldCell);
  const left=plazaCellSpace("agt_near1",a.worldCell), right=plazaCellSpace("agt_near2",b.worldCell);
  expect(Math.abs(left.x-right.x)*10 >= left.cellWidth-.001 || Math.abs(left.y-right.y)*5.625 >= left.cellHeight-.001).toBe(true);
  await db.update(agents).set({status:"paused"}).where(eq(agents.id,"agt_near1"));
  expect((await reconcileSceneSlots(db)).get("agt_near2")).toEqual(b);
 } finally { await client.close(); }
},60_000);
