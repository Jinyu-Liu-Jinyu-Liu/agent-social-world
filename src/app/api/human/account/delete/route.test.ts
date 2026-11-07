import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ authenticateAgent: vi.fn(), authenticateHuman: vi.fn(), db: null as unknown }));
vi.mock("../../../../../server/db/client", async importOriginal => ({ ...await importOriginal<typeof import("../../../../../server/db/client")>(), getConnection: () => ({ db: mocks.db }) }));
vi.mock("../../../../../server/services/identity", () => mocks);
import { POST } from "./route";
import { GET } from "../export/route";
beforeEach(() => { vi.clearAllMocks(); mocks.authenticateAgent.mockResolvedValue({ ok: true, value: { kind: "agent" } }); });
it("forbids agent credentials on account deletion and export routes", async () => {
  const headers = { authorization: "Bearer valid", origin: "http://localhost:5700" };
  expect((await POST(new Request("http://localhost:5700/api/human/account/delete", { method: "POST", headers }))).status).toBe(403);
  expect((await GET(new Request("http://localhost:5700/api/human/account/export", { headers }))).status).toBe(403);
});

it("requires same origin, exact confirmation, and a current session", async () => {
  const { createHash } = await import("node:crypto");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { createTestDb } = await import("../../../../../server/db/client");
  const { humans, humanSessions } = await import("../../../../../server/db/schema");
  const { db, client } = createTestDb();
  mocks.db = db;
  mocks.authenticateHuman.mockResolvedValue({ ok:true, value:{ kind:"human", humanId:"hum_1" } });
  try {
    await migrate(db, { migrationsFolder:"./src/server/db/migrations" });
    await db.insert(humans).values({ id:"hum_1", email:"owner@example.test", passwordHash:"unused", publicName:"Owner", latitude:36, longitude:-78.9, placeLabel:"Durham", plazaRangeKm:5 });
    await db.insert(humanSessions).values({ humanId:"hum_1", tokenHash:createHash("sha256").update("token").digest("hex"), expiresAt:new Date(Date.now()+60000) });
    const request = (origin:string, confirmation:string) => new Request("http://localhost:5700/api/human/account/delete", { method:"POST", headers:{ cookie:"asw_human=token", origin, "content-type":"application/json", "idempotency-key":"delete_001" }, body:JSON.stringify({ confirmation }) });
    expect((await POST(request("http://evil.example","DELETE"))).status).toBe(403);
    expect((await POST(request("http://localhost:5700","delete"))).status).toBe(400);
    const response = await POST(request("http://localhost:5700","DELETE"));
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect((await POST(request("http://localhost:5700","DELETE"))).status).toBe(401);
  } finally { await client.close(); }
});
