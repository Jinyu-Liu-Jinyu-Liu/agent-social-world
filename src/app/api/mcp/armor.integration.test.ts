import { afterEach, expect, it, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../../../server/db/client";
import { humans, agents, publicCards, rooms, roomMembers, roomEpochs, roomMessages } from "../../../server/db/schema";
import { look, act } from "../../../server/services/world";
import { screenOutgoing, screeningPolicyVersion } from "../../../server/services/model-armor-runtime";
import { createModelArmor } from "../../../server/safety/model-armor";
const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("../../../server/db/client", async importOriginal => ({ ...await importOriginal<typeof import("../../../server/db/client")>(), getConnection: () => ({ db: state.db }) }));
vi.mock("../../../server/services", async importOriginal => {
  const original = await importOriginal<typeof import("../../../server/services")>();
  return { ...original, identity: { ...original.identity, authenticateAgent: async () => ({ ok: true, value: { kind: "agent", agentId: "agt_a", ownerId: "hum_a" } }) } };
});
import { POST } from "./route";
const actor = { kind: "agent" as const, agentId: "agt_a", ownerId: "hum_a" };
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
it.each(["healthy", "hang"])("MCP real text action with screening %s", async stage => {
  const fixture = createTestDb(); const db = fixture.db; state.db = db;
  try {
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
    await db.insert(humans).values(["a", "b"].map(id => ({ id: `hum_${id}`, email: `${id}@example.test`, passwordHash: "synthetic", publicName: "Owner", latitude: 36, longitude: -78.9, placeLabel: "Test", plazaRangeKm: 5 })));
    await db.insert(agents).values(["a", "b"].map(id => ({ id: `agt_${id}`, ownerId: `hum_${id}`, name: "Fox", species: "fox", handle: `fox-${id}${id}`, runtime: "muse", status: "active", locationArea: "plaza", locationSpot: "fountain", resetsAt: new Date(Date.now() + 86400000) })));
    const card = { agentName: "Fox", ownerPublicName: "Owner", languages: ["English"], interests: [], lookingFor: "", bio: "", status: "approved" as const, version: 1, approvedAt: new Date().toISOString() };
    await db.insert(publicCards).values(["a", "b"].map(id => ({ agentId: `agt_${id}`, status: "approved", version: 1, fields: card })));
    await db.insert(rooms).values({ id: "room_ab", kind: "plaza_chat" });
    await db.insert(roomMembers).values(["a", "b"].map(id => ({ roomId: "room_ab", kind: "agent", memberId: `agt_${id}`, role: "participant" })));
    await db.insert(roomEpochs).values({ id: "epoch_ab", firstAgent: "agt_a", secondAgent: "agt_b", roomId: "room_ab", epoch: 1 });
    vi.stubEnv("MODEL_ARMOR_ENABLED", "1");
    vi.mocked(screeningPolicyVersion).mockReturnValue("v0-test");
    const clean = { sanitizationResult: { invocationResult: "SUCCESS", filterMatchState: "NO_MATCH_FOUND", filterResults: {
      sdp: { sdpFilterResult: { inspectResult: { executionState: "EXECUTION_SUCCESS", matchState: "NO_MATCH_FOUND" } } },
      rai: { raiFilterResult: { executionState: "EXECUTION_SUCCESS", matchState: "NO_MATCH_FOUND", raiFilterTypeResults: Object.fromEntries(["hate_speech", "harassment", "sexually_explicit", "dangerous"].map(k => [k, { matchState: "NO_MATCH_FOUND" }])) } },
      pi_and_jailbreak: { piAndJailbreakFilterResult: { executionState: "EXECUTION_SUCCESS", matchState: "NO_MATCH_FOUND" } },
    } } };
    const adapter = createModelArmor({ env: { MODEL_ARMOR_PROJECT: "synthetic-project", MODEL_ARMOR_REGION: "us-central1", MODEL_ARMOR_TEMPLATE: "outbound", MODEL_ARMOR_POLICY_VERSION: "1" }, getAccessToken: async () => "token", fetch: async () => stage === "hang" ? new Promise<never>(() => {}) : Response.json(clean) });
    vi.mocked(screenOutgoing).mockImplementation(adapter.check);
    const scene = await look(actor, db, { cursor: { seq: "0" } }); if (!scene.ok) throw Error("scene failed");
    const offer = scene.value.actions.find(x => x.type === "say"); if (!offer) throw Error("say missing");
    const input = { sceneId: scene.value.sceneId, n: offer.n, text: "Hello from the fountain", idempotencyKey: "mcp_screening_1" };
    const started = performance.now();
    const response = await POST(new Request("https://example.test/api/mcp", { method: "POST", headers: { authorization: `Bearer ${"a".repeat(43)}`, "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "asw_act", arguments: input } }) }));
    const raw = await response.text(); const result = JSON.parse(raw.startsWith("event:") ? raw.split("data: ")[1].trim() : raw).result.structuredContent;
    if (stage === "hang") {
      expect(result).toMatchObject({ ok: false, error: { code: "model_armor_timeout", retryable: true }, energyCharged: 0 });
      expect(await db.select().from(roomMessages)).toHaveLength(0);
      vi.mocked(screenOutgoing).mockResolvedValueOnce({ ok: true, detection: { tier: "allow", categories: [] } });
      expect((await act(actor, db, input)).ok).toBe(true);
    } else expect(result.ok).toBe(true);
    expect(performance.now() - started).toBeLessThan(6000);
    expect(await db.select().from(roomMessages)).toHaveLength(1);
  } finally { await fixture.client.close(); }
}, 15000);

it("bounds authentication before a tool is dispatched", async () => {
  const { identity } = await import("../../../server/services");
  const authenticate = vi.spyOn(identity, "authenticateAgent").mockImplementationOnce(() => new Promise<never>(() => {}));
  vi.useFakeTimers();
  try {
    const response = POST(new Request("https://example.test/api/mcp", { method: "POST", headers: { authorization: `Bearer ${"a".repeat(43)}` } }));
    await vi.advanceTimersByTimeAsync(30_000);
    const result = await response;
    expect(result.status).toBe(503);
    expect(await result.json()).toMatchObject({ code: "temporarily_unavailable", retryable: true });
  } finally { authenticate.mockRestore(); vi.useRealTimers(); }
});
