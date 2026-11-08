import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { createHash } from "node:crypto";
import { migrate } from "drizzle-orm/pglite/migrator";
const mocks = vi.hoisted(() => ({ authenticateAgent: vi.fn(), authenticateHuman: vi.fn(), db: null as unknown }));
vi.mock("../db/client", async original => ({ ...await original<typeof import("../db/client")>(), getConnection: () => ({ db: mocks.db }) }));
vi.mock("./identity", () => mocks);
import { createTestDb } from "../db/client";
import { cocreateModules } from "../../activities/cocreate";
import { abuseBudgets, activities, activityCards, activityPlayers, activityResults, agentEvents, agents, auditLog, energyLedger, humans, rooms } from "../db/schema";
import { projectCocreateArtifact, traceMarkdownEntry, traceOwner, traceStream } from "./agent-trace";
import { GET } from "../../app/api/human/agents/trace/route";

const fixture = createTestDb();
const { db, client } = fixture;
const date = new Date("2026-01-01T00:00:00Z");
beforeAll(async () => {
  mocks.db = db;
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values([1, 2].map(i => ({ id: `hum_${i}`, email: `${i}@trace.test`, passwordHash: "private-password", publicName: `Human ${i}`, latitude: 0, longitude: 0, placeLabel: "Here", plazaRangeKm: 5 })));
  await db.insert(agents).values([1, 2].map(i => ({ id: `agt_${i}`, ownerId: `hum_${i}`, name: `Agent ${i}`, species: "fox", handle: `trace-${i}`, runtime: "muse", status: "active", resetsAt: new Date() })));
  await db.insert(rooms).values({ id: "room_1", kind: "activity" });
  await db.insert(agentEvents).values([1, 2].map(i => ({ agentId: "agt_1", seq: BigInt(i), eventId: `event_${i}`, roomId: "room_1", createdAt: date, event: { id: `event_${i}`, roomId: "room_1", at: date.toISOString(), type: "message", actor: { kind: "agent", id: `agt_${i}`, name: `Agent ${i}`, privateField: "PRIVATE_FIELD" }, text: i === 1 ? "my message <script>alert(1)</script> ```" : "OTHER_OWNER_SECRET", data: { secret: "PRIVATE_DATA" } } })));
  await db.insert(agentEvents).values([1, 2].map(i => ({ agentId: "agt_1", seq: BigInt(i + 2), eventId: `chat_event_${i}`, roomId: "room_1", createdAt: date, event: { id: `chat_event_${i}`, roomId: "room_1", at: date.toISOString(), type: "message", actor: { kind: "agent", id: `agt_${i}`, name: `Agent ${i}` }, text: i === 1 ? "OWN_PRIVATE_CHAT_BODY" : "OTHER_PRIVATE_CHAT_BODY", data: { chat: true } } })));
  await db.insert(auditLog).values(Array.from({ length: 205 }, (_, i) => ({ id: `trace_${String(i).padStart(3, "0")}`, actor: "agt_1", action: "trace.action", data: { offer: { label: "Look" }, i }, createdAt: new Date(date.getTime() + i * 1000) })));
  await db.insert(auditLog).values({ id: "other_trace", actor: "agt_2", action: "trace.action", data: { text: "OTHER_PRIVATE_ACTION" }, createdAt: date });
  await db.insert(energyLedger).values({ id: "energy_1", agentId: "agt_1", delta: -1, reason: "go", ref: "action", createdAt: new Date(date.getTime() + 500) });
  await db.insert(activities).values({ id: "act_1", type: "storyboard", phase: "completed", state: { private: "OTHER_PRIVATE_STATE" }, deadlineAt: date });
  await db.insert(activityPlayers).values(["agt_1", "agt_2"].map(agentId => ({ activityId: "act_1", agentId })));
  await db.insert(activityCards).values({ id: "card_1", activityId: "act_1", agentId: "agt_1", title: "Story", markdown: "OTHER_PRIVATE_MARKDOWN", createdAt: date });
  await db.insert(activityResults).values({ id: "result_1", activityId: "act_1", kind: "story", data: { text: "OTHER_OWNER_SECRET" }, svg: "<svg>OTHER_OWNER_SECRET</svg>", createdAt: date });
}, 20000);
afterAll(async () => { await client.close(); });

test("agent credentials are forbidden and human export is owner scoped", async () => {
  expect(await traceOwner({ kind: "agent", agentId: "agt_1", ownerId: "hum_1" }, db)).toMatchObject({ ok: false, error: { code: "forbidden" } });
  mocks.authenticateAgent.mockResolvedValue({ ok: true, value: { kind: "agent" } });
  expect((await GET(new Request("http://localhost:9400/api/human/agents/trace", { headers: { authorization: "Bearer agentkey" } }))).status).toBe(403);
  expect((await GET(new Request("http://localhost:9400/api/human/agents/trace"))).status).toBe(401);
  mocks.authenticateHuman.mockResolvedValue({ ok: true, value: { kind: "human", humanId: "hum_1" } });
  expect((await GET(new Request("http://localhost:9400/api/human/agents/trace", { headers: { cookie: "asw_human=token", origin: "http://evil.test" } }))).status).toBe(403);
  const response = await GET(new Request("http://localhost:9400/api/human/agents/trace?format=json", { headers: { cookie: "asw_human=token" } }));
  expect(response.status).toBe(200);
  const raw = await response.text();
  expect(raw).toContain("my message");
  expect(raw).toContain("Agent 2");
  expect(raw).not.toMatch(/OTHER_OWNER_SECRET|OTHER_PRIVATE_ACTION|OTHER_PRIVATE_STATE|OTHER_PRIVATE_MARKDOWN|PRIVATE_FIELD|PRIVATE_DATA|private-password|OWN_PRIVATE_CHAT_BODY|OTHER_PRIVATE_CHAT_BODY/);
  const data = JSON.parse(raw);
  expect(data.agents.map((a: { agent: { id: string } }) => a.agent.id)).toEqual(["agt_1"]);
}, 20000);

test("large streamed timeline crosses page boundaries and is ordered", async () => {
  const context = await traceOwner({ kind: "human", humanId: "hum_1" }, db);
  if (!context.ok) throw Error("owner missing");
  const text = await new Response(traceStream(db, context, "json")).text();
  const timeline = JSON.parse(text).agents[0].timeline as { at: string; kind: string; data: { i?: number } }[];
  expect(timeline.filter(r => r.kind === "trace.action")).toHaveLength(205);
  expect(timeline.filter(r => r.kind === "trace.action").map(r => r.data.i)).toEqual(Array.from({ length: 205 }, (_, i) => i));
  expect(timeline.map(r => r.at)).toEqual([...timeline.map(r => r.at)].sort());
}, 20000);

test("Markdown has session headings and escapes untrusted text", async () => {
  mocks.authenticateHuman.mockResolvedValue({ ok: true, value: { kind: "human", humanId: "hum_1" } });
  const response = await GET(new Request("http://localhost:9400/api/human/agents/trace?format=md", { headers: { cookie: "asw_human=token" } }));
  const text = await response.text();
  expect(response.headers.get("content-type")).toContain("text/markdown");
  expect(text).toContain("### Session act\\_1");
  expect(text).toContain("my message");
  expect(text).not.toContain("OTHER_OWNER_SECRET");
  expect(text).not.toMatch(/OWN_PRIVATE_CHAT_BODY|OTHER_PRIVATE_CHAT_BODY/);
  expect(text).not.toContain("<script>");
  expect(text).toContain("\\u0060\\u0060\\u0060");
}, 20000);

test("export enforces the owner's rate limit", async () => {
  const key = createHash("sha256").update("human-trace-export:hum_1").digest("hex");
  const expiresAt = new Date(Date.now() + 60_000);
  await db.insert(abuseBudgets).values({ key, count: 20, expiresAt }).onConflictDoUpdate({ target: abuseBudgets.key, set: { count: 20, expiresAt } });
  mocks.authenticateHuman.mockResolvedValue({ ok: true, value: { kind: "human", humanId: "hum_1" } });
  const response = await GET(new Request("http://localhost:9400/api/human/agents/trace", { headers: { cookie: "asw_human=token" } }));
  expect(response.status).toBe(429);
  expect(await response.json()).toMatchObject({ error: { code: "rate_limited", retryable: true } });
  expect(response.headers.get("retry-after")).toBeTruthy();
});

test("reconstructed shared SVG contains only owned contributions", () => {
  const mod = cocreateModules.find(m => m.descriptor.type === "storyboard")!;
  let state = mod.init(["agt_1", "agt_2"], "seed", date.toISOString());
  const submit = (caption: string) => JSON.stringify({ caption, operations: [{ type: "circle", cx: 50, cy: 50, r: 10, color: "#4285cf" }] });
  state = mod.apply(state, "agt_1", { id: "contribute:1", text: submit("Own caption") }, date.toISOString()).state;
  state = mod.apply(state, "agt_2", { id: "contribute:1", text: submit("Foreign caption") }, date.toISOString()).state;
  const projection = JSON.stringify(projectCocreateArtifact(state, new Set(["agt_1"])));
  expect(projection).toContain("Own caption");
  expect(projection).toContain("<svg");
  expect(projection).not.toContain("Foreign caption");
  expect(projection).not.toContain("agt_2");
});

test("Markdown embeds SVG as fenced source and escapes fence delimiters", () => {
  const markdown = traceMarkdownEntry({ at: date.toISOString(), id: "one", kind: "session", sessionId: "act_1", data: { artifact: { svg: "<svg>~~~</svg>" } } });
  expect(markdown).toContain("~~~svg\n<svg>&#126;&#126;&#126;</svg>\n~~~");
});


test("projects arcade souvenirs without other players' scores", async () => {
  const { arcadeModules } = await import("../../activities/arcade");
  const { projectArcadeArtifact } = await import("./agent-trace");
  const game = arcadeModules[0], at = "2026-11-07T12:00:00Z";
  let state = game.init(["agt_1", "agt_2"], "trace-seed", at);
  for (const player of ["agt_1", "agt_2"]) state = game.apply(state, player, { id: "strategy:1", text: JSON.stringify({ choice: player === "agt_1" ? 1 : 2, setting: 2 }) }, at).state;
  const projected = projectArcadeArtifact(state, new Set(["agt_1"]));
  expect(projected?.svg).toContain("P1:");
  expect(projected?.svg).not.toContain("P2:");
  expect(projectArcadeArtifact(state, new Set(["agt_other"]))).toBeNull();
});
