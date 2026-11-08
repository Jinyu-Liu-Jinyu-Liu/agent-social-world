import { createHash } from "node:crypto";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { createTestDb } from "../../../../server/db/client";
import { agents, humanSessions, humans } from "../../../../server/db/schema";
import { GET } from "./route";
import { GET as stream } from "../stream/route";

const state=vi.hoisted(()=>({ connection:undefined as unknown }));
vi.mock("../../../../server/db/client",async original=>({ ...(await original<typeof import("../../../../server/db/client")>()),getConnection:()=>state.connection }));
const connection=createTestDb();
beforeAll(async()=>{
 state.connection=connection; const {db}=connection;
 await migrate(db,{migrationsFolder:"./src/server/db/migrations"});
 await db.insert(humans).values({id:"hum_slotroute",email:"slotroute@example.test",adultAttestedAt:new Date(),passwordHash:"unused",publicName:"Viewer",latitude:0,longitude:0,placeLabel:"Here",plazaRangeKm:5});
 await db.insert(agents).values({id:"agt_slotroute",ownerId:"hum_slotroute",name:"Frog",species:"frog",handle:"frog-rt",runtime:"test",status:"active",locationArea:"plaza",locationSpot:"fountain",resetsAt:new Date("2099-01-01")});
 await db.insert(humanSessions).values({tokenHash:createHash("sha256").update("slot-token").digest("hex"),humanId:"hum_slotroute",expiresAt:new Date("2099-01-01")});
});
afterAll(()=>connection.client.close());
test("legacy Plaza responses remain unchanged and opt-in HTTP and SSE share the slot",async()=>{
 const headers={cookie:"asw_human=slot-token"};
 const legacy=await GET(new Request("http://localhost/api/human/plaza",{headers}));
 const old=await legacy.json(); expect(legacy.status).toBe(200); expect(old.agents[0]).not.toHaveProperty("visualSlot"); expect(old.agents[0]).not.toHaveProperty("worldCell");
 const response=await GET(new Request("http://localhost/api/human/plaza?visual_slots=1",{headers}));
 const body=await response.json(); expect(response.status).toBe(200); expect(body.agents[0].visualSlot).toEqual(expect.any(Number)); expect(body.agents[0].worldCell).toEqual(expect.any(Number));
 const events=await stream(new Request("http://localhost/api/human/stream?visual_slots=1",{headers}));
 const reader=events.body!.getReader(), decode=new TextDecoder();
 await reader.read(); await reader.read(); const snapshot=decode.decode((await reader.read()).value);
 expect(snapshot).toContain('event: world_snapshot');
 const streamed=JSON.parse(snapshot.split("data: ")[1]).view.agents[0];
 expect(streamed.visualSlot).toBe(body.agents[0].visualSlot); expect(streamed.worldCell).toBe(body.agents[0].worldCell);
 await reader.cancel();
}, 30_000);
