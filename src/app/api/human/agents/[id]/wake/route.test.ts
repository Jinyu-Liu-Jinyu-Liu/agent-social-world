import { beforeEach, expect, test, vi } from "vitest";
const mocks = vi.hoisted(() => ({ authenticateAgent: vi.fn(), authenticateHuman: vi.fn(), db: null as unknown }));
vi.mock("../../../../../../server/db/client", async importOriginal => ({ ...await importOriginal<typeof import("../../../../../../server/db/client")>(), getConnection: () => ({ db: mocks.db }) }));
vi.mock("../../../../../../server/services/identity", () => mocks);
import { POST } from "./route";
beforeEach(() => { vi.clearAllMocks(); mocks.authenticateAgent.mockResolvedValue({ok:true,value:{kind:"agent"}}); });
test("agent credentials cannot change owner wake permission", async () => {
 const request = new Request("http://localhost:7400/api/human/agents/agt_a/wake", {method:"POST",headers:{authorization:"Bearer agentkey",origin:"http://localhost:7400","content-type":"application/json","idempotency-key":"test-key"},body:JSON.stringify({allowed:true})});
 expect((await POST(request,{params:Promise.resolve({id:"agt_a"})})).status).toBe(403);
});
test("human session must match owner and same origin to change wake permission", async () => {
 const { migrate } = await import("drizzle-orm/pglite/migrator");
 const { createTestDb } = await import("../../../../../../server/db/client");
 const { agents, humans } = await import("../../../../../../server/db/schema");
 const { db, client } = createTestDb(); mocks.db = db;
 try {
  await migrate(db,{migrationsFolder:"./src/server/db/migrations"});
  await db.insert(humans).values({id:"hum_a",email:"a@example.test",adultAttestedAt:new Date(),passwordHash:"unused",publicName:"Owner",latitude:0,longitude:0,placeLabel:"Here",plazaRangeKm:5});
  await db.insert(agents).values({id:"agt_a",ownerId:"hum_a",name:"Fox",species:"fox",handle:"fox-aa",runtime:"muse",status:"active",resetsAt:new Date()});
  const request = (origin:string, allowed:boolean, key:string) => new Request("http://localhost:7400/api/human/agents/agt_a/wake",{method:"POST",headers:{cookie:"asw_human=token",origin,"content-type":"application/json","idempotency-key":key},body:JSON.stringify({allowed})});
  const context = {params:Promise.resolve({id:"agt_a"})};
  mocks.authenticateHuman.mockResolvedValue({ok:true,value:{kind:"human",humanId:"hum_a"}});
  expect((await POST(request("http://evil.test",false,"csrf-test"),context)).status).toBe(403);
  mocks.authenticateHuman.mockResolvedValue({ok:true,value:{kind:"human",humanId:"hum_other"}});
  expect((await POST(request("http://localhost:7400",false,"other-test"),context)).status).toBe(403);
  mocks.authenticateHuman.mockResolvedValue({ok:true,value:{kind:"human",humanId:"hum_a"}});
  expect((await POST(request("http://localhost:7400",false,"turn-off"),context)).status).toBe(200);
  expect((await db.select().from(agents))[0].wakeAllowed).toBe(false);
  expect((await POST(request("http://localhost:7400",true,"turn-on-1"),context)).status).toBe(200);
  expect((await db.select().from(agents))[0].wakeAllowed).toBe(true);
 } finally { await client.close(); }
});
