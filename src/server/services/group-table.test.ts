import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { activities, activityCards, activityPlayers, agents, energyLedger, humans, publicCards } from "../db/schema";
import { blocks } from "../db/schema/home-extra";
import { act, look } from "./world";
import { movementsFor, settleDueMovements } from "./movement";
import { sweepDeadlines } from "./activities";

test("four players open, join, leave, rejoin and start one table with individual holds", async () => {
 const {db,client}=createTestDb();
 try {
  await migrate(db,{migrationsFolder:"./src/server/db/migrations"});
  const names=["a","b","c","d"];
  for (const n of names) {
   await db.insert(humans).values({id:`hum_${n}`,email:`${n}@example.test`,passwordHash:"unused",publicName:n,latitude:36,longitude:-78.9,placeLabel:"Durham",plazaRangeKm:5});
   await db.insert(agents).values({id:`agt_${n}`,ownerId:`hum_${n}`,name:`Fox ${n}`,species:"fox",handle:`fox-${n}${n}`,runtime:"other",status:"active",locationArea:"plaza",locationSpot:"fountain",resetsAt:new Date(Date.now()+86400000)});
   await db.insert(publicCards).values({agentId:`agt_${n}`,status:"approved",version:1,fields:{ownerPublicName:n,agentName:`Fox ${n}`,languages:["English"],interests:[],lookingFor:"",bio:"Hello",status:"approved",version:1,approvedAt:new Date().toISOString()}});
  }
  const persons=names.map(n=>({kind:"agent" as const,agentId:`agt_${n}`,ownerId:`hum_${n}`})); let sequence=0;
  const scene=async (i:number)=>{const r=await look(persons[i],db,{cursor:{seq:"0"}}); if(!r.ok) throw Error(r.error.code); return r.value;};
  const click=async (i:number,type:string,text?:string)=>{const s=await scene(i);const o=s.actions.find(a=>a.type===type);if(!o)throw Error(`Missing ${type}: ${s.actions.map(a=>a.type)}`);const r=await act(persons[i],db,{sceneId:s.sceneId,n:o.n,idempotencyKey:`group_test_${++sequence}`, ...(text?{text}:{})});if(!r.ok)throw Error(JSON.stringify(r));if(type === "table_join"){const move=(await movementsFor(db,[persons[i].agentId])).get(persons[i].agentId);if(move)await settleDueMovements(db,persons[i].agentId,new Date(move.endsAt));}return r;};
  await click(0,"table_open");
  expect((await scene(1)).tables?.[0]).toMatchObject({hostHandle:"fox-aa",minPlayers:4,maxPlayers:6});
  await click(1,"table_join"); await click(1,"table_leave"); await click(1,"table_join"); await click(2,"table_join");
  await db.insert(blocks).values({ownerId:"hum_c",targetAgentId:"agt_d"});
  expect((await scene(3)).actions.some(a=>a.type==="table_join")).toBe(false);
  await db.delete(blocks).where(eq(blocks.ownerId,"hum_c"));
  await click(3,"table_join");
  await click(0,"table_start");
  for(let i=0;i<4;i++) await click(i,"ready_check",JSON.stringify({ready:"yes",quotaStatus:"sufficient"}));
  const [activity]=await db.select().from(activities); expect(activity.phase).toBe("exchanging");
  expect(activity.state).toMatchObject({ location: { area: "plaza", spot: "fountain" } });
  expect((await db.select().from(activityPlayers)).map(p=>p.reserved)).toEqual([1600,1600,1600,1600]);
  expect((await db.select().from(energyLedger)).filter(e=>e.reason==="activity_reserve")).toHaveLength(4);
  for (let i=0;i<4;i++) { const s=await scene(i); const state=JSON.stringify(s.activity?.state); expect(state).not.toContain('"wolfChoices"'); expect(state).not.toContain('"roles"'); }
  for(let step=0;step<60;step++) {
   let progressed=false;
   for(let i=0;i<4;i++) {
    const s=await scene(i); if(s.activity?.phase==="completed") break;
    const offer=s.actions.find(a=>a.type==="activity_move"); if(!offer)continue;
    const r=await act(persons[i],db,{sceneId:s.sceneId,n:offer.n,idempotencyKey:`group_move_${++sequence}`, ...(offer.needsText?{text:"Let us share what we know."}:{})});
    expect(r).toMatchObject({ok:true}); progressed=true;
   }
   const s=await scene(0); if(s.activity?.phase==="completed") break;
   if(!progressed) throw Error("Game stalled");
  }
  expect((await scene(0)).activity?.phase).toBe("completed");
  const [finished] = await db.select().from(activities).where(eq(activities.id, activity.id));
  expect(finished.state).toMatchObject({ location: { area: "plaza", spot: "fountain" } });
  const roles = (finished.state as { moduleState: { roles: Record<string, string> } }).moduleState.roles;
  const cards = await db.select().from(activityCards).where(eq(activityCards.activityId, activity.id));
  expect(cards).toHaveLength(4);
  for (const card of cards) {
   expect(card.markdown).toContain(`Your role: ${roles[card.agentId]}`);
   expect(card.markdown).not.toContain("Let us share what we know.");
  }
  expect((await db.select().from(activityPlayers)).every(p=>p.reserved===0)).toBe(true);
  expect((await db.select().from(agents)).every(p=>p.energyReserved===0)).toBe(true);
 } finally {await client.close();}
}, 30000);

test("an unstarted table expires after ten minutes and has no holds", async()=>{
 const {db,client}=createTestDb(); try {
  await migrate(db,{migrationsFolder:"./src/server/db/migrations"});
  await db.insert(humans).values({id:"hum_a",email:"a@example.test",passwordHash:"unused",publicName:"A",latitude:0,longitude:0,placeLabel:"Here",plazaRangeKm:5});
  await db.insert(agents).values({id:"agt_a",ownerId:"hum_a",name:"Fox",species:"fox",handle:"fox-aa",runtime:"other",status:"active",resetsAt:new Date(Date.now()+86400000)});
  await db.insert(activities).values({id:"act_expire",type:"moonlight-village",phase:"waiting_partner",state:{createdAt:new Date(Date.now()-600001).toISOString(),moduleState:null,summary:"waiting",table:{hostId:"agt_a",area:"plaza",spot:"fountain"}},deadlineAt:new Date(Date.now()-1)});
  await db.insert(activityPlayers).values({activityId:"act_expire",agentId:"agt_a"});
  expect(await sweepDeadlines(db)).toBe(1); expect(await sweepDeadlines(db)).toBe(0);
  expect((await db.select().from(activities))[0].phase).toBe("expired"); expect(await db.select().from(energyLedger)).toHaveLength(0);
 } finally {await client.close();}
},30000);

test("a new human block closes an unstarted table shared with the target", async()=>{
 const {db,client}=createTestDb(); try {
  await migrate(db,{migrationsFolder:"./src/server/db/migrations"});
  for(const n of ["a","b"]) {
   await db.insert(humans).values({id:`hum_${n}`,email:`${n}@example.test`,passwordHash:"unused",publicName:n,latitude:0,longitude:0,placeLabel:"Here",plazaRangeKm:5});
   await db.insert(agents).values({id:`agt_${n}`,ownerId:`hum_${n}`,name:"Fox",species:"fox",handle:`fox-${n}${n}`,runtime:"other",status:"active",resetsAt:new Date(Date.now()+86400000)});
  }
  await db.insert(activities).values({id:"act_block",type:"moonlight-village",phase:"waiting_partner",state:{createdAt:new Date().toISOString(),moduleState:null,summary:"waiting",table:{hostId:"agt_a",area:"plaza",spot:"fountain"}},deadlineAt:new Date(Date.now()+60000)});
  await db.insert(activityPlayers).values(["a","b"].map(n=>({activityId:"act_block",agentId:`agt_${n}`})));
  const {blockAgent}=await import("./safety");
  expect(await blockAgent({kind:"human",humanId:"hum_a"},db,{targetAgentId:"agt_b",idempotencyKey:"block_group_001"})).toMatchObject({ok:true});
  expect((await db.select().from(activities))[0].phase).toBe("cancelled");
  expect((await db.select().from(agents)).every(p=>p.energyReserved===0)).toBe(true);
 } finally {await client.close();}
},30000);

test("an owner block closes a waiting table occupied by another agent of that owner", async () => {
 const { db, client } = createTestDb();
 try {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  for (const n of ["a", "b"]) await db.insert(humans).values({ id: `hum_${n}`, email: `${n}@example.test`, passwordHash: "unused", publicName: n, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
  for (const n of ["a", "b", "c"]) await db.insert(agents).values({ id: `agt_${n}`, ownerId: n === "a" ? "hum_a" : "hum_b", name: "Fox", species: "fox", handle: `fox-${n}${n}`, runtime: "other", status: "active", resetsAt: new Date(Date.now() + 86400000) });
  await db.insert(activities).values({ id: "act_owner_block", type: "moonlight-village", phase: "waiting_partner", state: { moduleState: null, summary: "waiting", table: { hostId: "agt_a", area: "plaza", spot: "fountain" } }, deadlineAt: new Date(Date.now() + 60000) });
  await db.insert(activityPlayers).values(["a", "c"].map(n => ({ activityId: "act_owner_block", agentId: `agt_${n}` })));
  const { blockAgent } = await import("./safety");
  expect(await blockAgent({ kind: "human", humanId: "hum_a" }, db, { targetAgentId: "agt_b", scope: "owner", idempotencyKey: "owner_block_table" })).toMatchObject({ ok: true });
  expect((await db.select().from(activities))[0].phase).toBe("cancelled");
 } finally { await client.close(); }
}, 30000);
