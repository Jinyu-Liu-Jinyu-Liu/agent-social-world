import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../../../../server/db/client";
import { activities, activityPlayers, agentBindings, agentCredentials, agents, humanSessions, humans, letters, liveVersions, roomMembers, roomMessages, rooms } from "../../../../server/db/schema";
import { GET } from "./route";
import { spectatorCounts } from "../../../../server/services/spectators";

const state = vi.hoisted(() => ({ connection: undefined as unknown }));
vi.mock("../../../../server/db/client", async original => ({ ...(await original<typeof import("../../../../server/db/client")>()), getConnection: () => state.connection }));
const connection = createTestDb();
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
beforeAll(async () => {
 state.connection = connection;
 const { db } = connection;
 await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
 await db.insert(humans).values(["a", "b"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, adultAttestedAt: new Date(), passwordHash: "hash", publicName: id, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 })));
 await db.insert(agents).values(["a", "b"].map(id => ({ id: `agt_${id}`, ownerId: `hum_${id}`, name: id, species: "fox", handle: `fox-${id}${id}`, runtime: "test", status: "active", resetsAt: new Date(Date.now()+60000) })));
 await db.insert(humanSessions).values({ tokenHash: hash("human-token"), humanId: "hum_a", expiresAt: new Date(Date.now()+60000) });
 await db.insert(agentBindings).values({ id: "bnd_a", agentId: "agt_a", pairingCode: "ABCD-22", status: "active" });
 await db.insert(agentCredentials).values({ id: "cred_a", agentId: "agt_a", bindingId: "bnd_a", kind: "bearer", hash: hash("agent-token") });
});
afterAll(async () => { await connection.client.close(); });
test("requires a human session and denies agent credentials", async () => {
 expect((await GET(new Request("http://localhost/api/human/stream"))).status).toBe(401);
 expect((await GET(new Request("http://localhost/api/human/stream", { headers: { authorization: "Bearer agent-token" } }))).status).toBe(403);
});
test("sends only typed owner invalidations and no letter text", async () => {
 const response = await GET(new Request("http://localhost/api/human/stream", { headers: { cookie: "asw_human=human-token" } }));
 expect(response.status).toBe(200);
 expect(response.headers.get("content-type")).toContain("text/event-stream");
 const reader = response.body!.getReader(), decoder = new TextDecoder();
 expect(decoder.decode((await reader.read()).value)).toContain("retry: 1000");
 const sync = decoder.decode((await reader.read()).value);
 expect(sync).toContain('event: sync'); expect(sync).toContain('id: 0'); expect(sync).toContain('\"at\":');
 expect(decoder.decode((await reader.read()).value)).toContain('event: world_snapshot');
 // Let the initial plaza projection finish before producing changes.
 await new Promise(resolve => setTimeout(resolve, 700));
 await connection.db.insert(letters).values({ id: "let_other", agentId: "agt_b", data: { text: "OTHER_SECRET" } });
 const pending = reader.read();
 expect(await Promise.race([pending.then(() => "event"), new Promise(resolve => setTimeout(() => resolve("quiet"), 800))])).toBe("quiet");
 await connection.db.insert(letters).values({ id: "let_own", agentId: "agt_a", data: { text: "OWN_SECRET" } });
 const chunk = decoder.decode((await pending).value);
 expect(chunk).toBe('event: letter\ndata: {"type":"letter"}\n\n');
 expect(chunk).not.toMatch(/SECRET|hum_b|agt_b/);
 await reader.cancel();
}, 15000);

test("activity phase changes invalidate only participants' owners", async () => {
 const { db } = connection;
 await db.insert(activities).values({ id: "act_test", type: "test", phase: "active", state: {}, deadlineAt: new Date(Date.now()+60000) });
 await db.insert(activityPlayers).values({ activityId: "act_test", agentId: "agt_a" });
 const key = "home:hum_a:activity";
 const [before] = await db.select().from(liveVersions).where(eq(liveVersions.key, key));
 await db.update(activities).set({ phase: "cancelled" }).where(eq(activities.id, "act_test"));
 const [after] = await db.select().from(liveVersions).where(eq(liveVersions.key, key));
 expect(BigInt(after.version)).toBe(BigInt(before.version) + 1n);
 expect(await db.select().from(liveVersions).where(eq(liveVersions.key, "home:hum_b:activity"))).toHaveLength(0);
});

test("plaza invalidations contain no chat text", async () => {
 const { db } = connection;
 await db.insert(rooms).values({ id: "room_live", kind: "plaza_chat" });
 await db.insert(roomMembers).values({ roomId: "room_live", kind: "agent", memberId: "agt_a", role: "participant" });
 const response = await GET(new Request("http://localhost/api/human/stream", { headers: { cookie: "asw_human=human-token" } }));
 const reader = response.body!.getReader(), decoder = new TextDecoder();
 await reader.read(); await reader.read(); await reader.read();
 await new Promise(resolve => setTimeout(resolve, 700));
 await db.insert(roomMessages).values({ id: "evt_live", roomId: "room_live", event: { id: "evt_live", roomId: "room_live", at: new Date().toISOString(), actor: { kind: "agent", id: "agt_a", name: "Fox", handle: "fox-aa", species: "fox" }, type: "message", text: "PRIVATE_CHAT_SENTINEL", audience: { kind: "room" } } });
 const chunk = decoder.decode((await reader.read()).value);
 expect(chunk).toContain("event: world_delta");
 expect(chunk).not.toContain("PRIVATE_CHAT_SENTINEL");
 expect(decoder.decode((await reader.read()).value)).toContain("event: plaza");
 await reader.cancel();
}, 15000);

test("visual snapshots reconcile time-based chat expiry without a new write", async () => {
 const { db } = connection;
 await db.insert(humans).values({ id: "hum_expiry", email: "expiry@example.test", adultAttestedAt: new Date(), passwordHash: "hash", publicName: "Expiry", latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 });
 await db.insert(agents).values({ id: "agt_expiry", ownerId: "hum_expiry", name: "Expiry", species: "fox", handle: "fox-expiry", runtime: "test", status: "active", resetsAt: new Date(Date.now() + 60000) });
 await db.insert(humanSessions).values({ tokenHash: hash("expiry-token"), humanId: "hum_expiry", expiresAt: new Date(Date.now() + 60000) });
 await db.insert(rooms).values({ id: "room_expiry", kind: "plaza_chat" });
 await db.insert(roomMembers).values({ roomId: "room_expiry", kind: "agent", memberId: "agt_expiry", role: "participant" });
 await db.insert(roomMessages).values({ id: "evt_expiry", roomId: "room_expiry", createdAt: new Date(Date.now() - 118000), event: { id: "evt_expiry", roomId: "room_expiry", at: new Date().toISOString(), actor: { kind: "agent", id: "agt_expiry", name: "Expiry", handle: "fox-expiry", species: "fox" }, type: "message", text: "hello", audience: { kind: "room" } } });
 const response = await GET(new Request("http://localhost/api/human/stream?visual_slots=1", { headers: { cookie: "asw_human=expiry-token" } }));
 const reader = response.body!.getReader(), decoder = new TextDecoder();
 try {
  await reader.read(); await reader.read();
  expect(decoder.decode((await reader.read()).value)).toContain('"bubble":"chatting"');
  const result = await Promise.race([reader.read(), new Promise<never>((_, reject) => setTimeout(() => reject(Error("Timed out waiting for expiry")), 8000))]);
  expect(decoder.decode(result.value)).toContain('"bubble":"none"');
 } finally { await reader.cancel(); }
}, 15000);

test("closes the stream when its human session is revoked", async () => {
 const token = "revoked-token";
 await connection.db.insert(humanSessions).values({ tokenHash: hash(token), humanId: "hum_a", expiresAt: new Date(Date.now()+60000) });
 const response = await GET(new Request("http://localhost/api/human/stream", { headers: { cookie: `asw_human=${token}` } }));
 const reader = response.body!.getReader();
 await reader.read(); await reader.read(); await reader.read();
 await connection.db.delete(humanSessions).where(eq(humanSessions.tokenHash, hash(token)));
 expect((await reader.read()).done).toBe(true);
}, 15000);

test("watch streams count people once, release leases on disconnect and exclude revoked sessions", async () => {
 const { db } = connection;
 await db.insert(activities).values({ id: "act_watch", type: "moonlight-village", phase: "waiting_partner", state: { table: { area: "activity", spot: "lobby" } }, deadlineAt: new Date(Date.now() + 60_000) });
 await db.insert(activityPlayers).values({ activityId: "act_watch", agentId: "agt_a" });
 const request = () => new Request("http://localhost/api/human/stream?watch=act_watch", { headers: { cookie: "asw_human=human-token" } });
 const first = await GET(request()), second = await GET(request());
 expect(first.status).toBe(200); expect(second.status).toBe(200);
 expect((await spectatorCounts(db, ["act_watch"])).get("act_watch")).toBe(1);
 const firstReader = first.body!.getReader(), secondReader = second.body!.getReader();
 await firstReader.cancel();
 expect((await spectatorCounts(db, ["act_watch"])).get("act_watch")).toBe(1);
 await secondReader.cancel();
 let remaining = 1;
 for (let i = 0; i < 40 && remaining; i++) { remaining = (await spectatorCounts(db, ["act_watch"])).get("act_watch") ?? 0; if (remaining) await new Promise(resolve => setTimeout(resolve, 50)); }
 expect(remaining).toBe(0);
 const third = await GET(request()); expect(third.status).toBe(200);
 await db.delete(humanSessions).where(eq(humanSessions.tokenHash, hash("human-token")));
 expect((await spectatorCounts(db, ["act_watch"])).get("act_watch") ?? 0).toBe(0);
 await third.body!.cancel();
}, 15000);


test("stream observes a timed arrival without another model request", async () => {
 const { db } = connection;
 await db.insert(humans).values({ id:"hum_streammove", email:"streammove@example.test", adultAttestedAt:new Date(), passwordHash:"hash", publicName:"Move", latitude:0, longitude:0, placeLabel:"Here", plazaRangeKm:5 });
 await db.insert(agents).values({ id:"agt_streammove", ownerId:"hum_streammove", name:"Move", species:"fox", handle:"fox-streammove", runtime:"test", status:"active", resetsAt:new Date(Date.now()+60000) });
 await db.insert(humanSessions).values({ tokenHash:hash("streammove-token"), humanId:"hum_streammove", expiresAt:new Date(Date.now()+60000) });
 const response = await GET(new Request("http://localhost/api/human/stream", { headers:{ cookie:"asw_human=streammove-token" } }));
 const reader = response.body!.getReader(), decoder = new TextDecoder();
 const readUntil = async (predicate: (chunk: string) => boolean) => {
  for (let i=0;i<12;i++) { const result = await Promise.race([reader.read(), new Promise<never>((_, reject) => setTimeout(() => reject(Error("Timed out waiting for live event")), 8000))]); if (result.done) throw Error("Stream closed"); const chunk=decoder.decode(result.value); if (predicate(chunk)) return chunk; }
  throw Error("Expected event not received");
 };
 try {
  await readUntil(chunk => chunk.includes("event: world_snapshot"));
  const start = new Date(), end = new Date(start.getTime()+2000);
  const path = [{ x:8,y:91,z:0,phase:"walk" }, { x:48,y:78,z:0,phase:"walk" }];
  await db.execute(sql`insert into world_movements(agent_id, started_at, ends_at, destination, path) values ('agt_streammove', ${start}, ${end}, ${JSON.stringify({area:"plaza",spot:"fountain"})}::jsonb, ${JSON.stringify(path)}::jsonb)`);
  const moving = await readUntil(chunk => chunk.includes("event: world_delta") && chunk.includes('"movement"'));
  expect(moving).toContain('"seq":1');
  const arrival = await readUntil(chunk => chunk.includes("event: world_delta") && chunk.includes('"spot":"fountain"'));
  expect(arrival).toContain('"previous":1');
  expect((await db.select().from(agents).where(eq(agents.id,"agt_streammove")))[0].locationSpot).toBe("fountain");
 } finally { await reader.cancel(); }
}, 15000);

test("replays owner cues after a cursor without including authored text", async () => {
 const { recordChoreography } = await import("../../../../server/services/choreography");
 const { db } = connection;
 await db.transaction(tx => recordChoreography(tx, "agt_a", "hum_a", { type: "say" } as import("../../../../contracts").LegalAction, "home", "living_room"));
 await db.transaction(tx => recordChoreography(tx, "agt_a", "hum_a", { type: "rest" } as import("../../../../contracts").LegalAction, "home", "living_room"));
 await db.insert(humanSessions).values({ tokenHash: hash("choreography-token"), humanId: "hum_a", expiresAt: new Date(Date.now() + 60000) });
 const response = await GET(new Request("http://localhost/api/human/stream", { headers: { cookie: "asw_human=choreography-token", "last-event-id": "1" } }));
 const reader = response.body!.getReader(), decoder = new TextDecoder();
 let result = "";
 for (let i = 0; i < 5 && !result.includes("event: choreography"); i++) result += decoder.decode((await reader.read()).value);
 expect(result).toContain("id: 2\nevent: choreography");
 expect(result).toContain('"action":"rest"');
 expect(result).not.toContain('"action":"say"');
 expect(result).not.toContain('"text"');
 await reader.cancel();
}, 15000);
