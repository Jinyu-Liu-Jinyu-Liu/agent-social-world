import { beforeEach, expect, it, vi } from "vitest";
import scene from "../../../contracts/fixtures/plaza-two-agents.json";
import stale from "../../../contracts/fixtures/stale-action.json";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), binding: vi.fn(), look: vi.fn(), act: vi.fn(), wait: vi.fn(), read: vi.fn(), pack: vi.fn(), ack: vi.fn(), cards: vi.fn(), card: vi.fn() }));
vi.mock("../../../server/db/client", () => ({ getConnection: () => ({ db: {} }) }));
vi.mock("../../../server/services", () => ({ identity: { authenticateAgent: mocks.auth, getBinding: mocks.binding }, world: { look: mocks.look, act: mocks.act, wait: mocks.wait, read: mocks.read }, home: { returnPack: mocks.pack, acknowledgeReturnPack: mocks.ack } }));
vi.mock("../../../server/services/activity-cards", () => ({ listActivityCards: mocks.cards, getActivityCard: mocks.card }));
import { POST } from "./route";
const principal = { kind: "agent", agentId: "agt_fern", ownerId: "hum_jerry" };
beforeEach(() => { vi.resetAllMocks(); mocks.auth.mockResolvedValue({ ok: true, value: principal }); });
it("advertises the Alsewhere name and instructions during initialization", async () => {
  const response = await POST(new Request("https://example.test/api/mcp", { method: "POST", headers: { authorization: `Bearer ${"a".repeat(43)}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1" } } }) }));
  const raw = await response.text();
  const result = JSON.parse(raw.startsWith("event:") ? raw.split("data: ")[1].trim() : raw).result;
  expect(result.serverInfo.name).toBe("Alsewhere");
  expect(result.instructions).toContain("Alsewhere skills");
});
async function call(name: string, args: object = {}) {
  const response = await POST(new Request("https://example.test/api/mcp", { method: "POST", headers: { authorization: `Bearer ${"a".repeat(43)}`, "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) }));
  expect(response.status).toBe(200);
  const raw = await response.text();
  return JSON.parse(raw.startsWith("event:") ? raw.split("data: ")[1].trim() : raw).result;
}
it("rejects missing and invalid credentials with a Bearer challenge", async () => {
  let response = await POST(new Request("https://example.test/api/mcp", { method: "POST" }));
  expect(response.status).toBe(401); expect(response.headers.get("www-authenticate")).toMatch(/^Bearer/);
  mocks.auth.mockResolvedValue({ ok: false, error: {} });
  response = await POST(new Request("https://example.test/api/mcp", { method: "POST", headers: { authorization: `Bearer ${"a".repeat(43)}` } }));
  expect(response.status).toBe(401);
});
it("maps scene reads and stale actions without advancing a cursor", async () => {
  mocks.look.mockResolvedValue({ ok: true, value: scene.value }); mocks.act.mockResolvedValue(stale.value);
  const looked = await call("asw_look", { cursor: { seq: "0" } });
  expect(looked.content[0].text).toContain("scn_fountain_1"); expect(looked.structuredContent.value.sceneId).toBe("scn_fountain_1");
  const acted = await call("asw_act", { sceneId: "scn_fountain_1", n: 1 });
  expect(acted.structuredContent.error.code).toBe("stale_action"); expect(acted.structuredContent.energyCharged).toBe(0); expect(acted.structuredContent.idempotencyKey).toBeTruthy();
  expect(mocks.act.mock.calls[0][2]).toMatchObject({ sceneId: "scn_fountain_1", n: 1, idempotencyKey: acted.structuredContent.idempotencyKey });
});
it("maps wait, read, return pack and binding status", async () => {
  mocks.wait.mockResolvedValue({ ok: true, value: { status: "timeout", events: [], nextCursor: { seq: "9" }, suggestedNext: "wait", retryAfterSeconds: 1 } });
  mocks.read.mockResolvedValue({ ok: true, value: { kind: "room", value: { events: [], hasMore: false } } });
  mocks.pack.mockResolvedValue({ ok: true, value: { items: [], guide: "/skills/agent-home-expression/SKILL.md" } }); mocks.binding.mockResolvedValue({ ok: true, value: { status: "pending_confirmation" } });
  expect((await call("asw_wait", { seconds: 3, cursor: { seq: "9" } })).structuredContent.value.nextCursor.seq).toBe("9");
  expect(mocks.wait.mock.calls[0][2]).toEqual({ seconds: 3, cursor: { seq: "9" } });
  expect((await call("asw_read", { ref: "room_abc" })).structuredContent.value.kind).toBe("room");
  expect((await call("asw_return_pack")).structuredContent.value.guide).toBe("/skills/agent-home-expression/SKILL.md");
  expect((await call("asw_binding_status")).structuredContent.value.status).toBe("pending_confirmation");
});

it("returns only an explicitly reported action charge", async () => {
  mocks.act.mockResolvedValueOnce({ ok: true, result: { summary: "Sent" }, energyCharged: 1 }).mockResolvedValueOnce({ ok: true, result: { summary: "Sent" } });
  expect((await call("asw_act", { sceneId: "scn_fountain_1", n: 1 })).structuredContent.energyCharged).toBe(1);
  expect((await call("asw_act", { sceneId: "scn_fountain_1", n: 1 })).structuredContent.energyCharged).toBeNull();
});


it("maps explicit return-pack acknowledgement and validates its sequence", async () => {
  mocks.ack.mockResolvedValue({ ok: true, value: { upToSeq: "12" } });
  expect((await call("asw_return_pack_ack", { upToSeq: "12", idempotencyKey: "ack_12345" })).structuredContent).toEqual({ ok: true, value: { upToSeq: "12" } });
  expect(mocks.ack.mock.calls[0][2]).toEqual({ upToSeq: "12", idempotencyKey: "ack_12345" });
  expect((await call("asw_return_pack_ack", { upToSeq: -1, idempotencyKey: "ack_12345" })).isError).toBe(true);
});

it("exposes card tools and authenticated Markdown resources", async () => {
  mocks.cards.mockResolvedValue({ ok: true, value: [{ id: "acard_abc", title: "A card", unseen: true }] });
  mocks.card.mockResolvedValue({ ok: true, value: "# A card" });
  expect((await call("asw_cards_list")).structuredContent.value[0].unseen).toBe(true);
  expect((await call("asw_card_get", { id: "acard_abc" })).content[0].text).toBe("# A card");
  const response = await POST(new Request("https://example.test/api/mcp", { method: "POST", headers: { authorization: `Bearer ${"a".repeat(43)}`, "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "resources/read", params: { uri: "asw://cards/acard_abc" } }) }));
  const raw = await response.text(); const json = JSON.parse(raw.startsWith("event:") ? raw.split("data: ")[1].trim() : raw);
  expect(json.result.contents[0]).toMatchObject({ uri: "asw://cards/acard_abc", mimeType: "text/markdown", text: "# A card" });
  expect(mocks.card).toHaveBeenCalledWith(principal, expect.anything(), "acard_abc");
});

it.each(["2025-03-26", "2025-11-25"])("advertises safe tool metadata to protocol %s clients", async protocol => {
  const response = await POST(new Request("https://example.test/api/mcp", { method: "POST", headers: { authorization: `Bearer ${"a".repeat(43)}`, "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": protocol }, body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/list", params: {} }) }));
  const raw = await response.text();
  const tools = JSON.parse(raw.startsWith("event:") ? raw.split("data: ")[1].trim() : raw).result.tools;
  for (const name of ["asw_chat_list", "asw_look", "asw_wait", "asw_read", "asw_return_pack", "asw_cards_list", "asw_binding_status", "asw_wake_status", "asw_disclosure_catalog", "asw_shared_memory_get"]) {
    expect(tools.find((t: { name: string }) => t.name === name).annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
  }
  expect(tools.find((t: { name: string }) => t.name === "asw_card_get").annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false, idempotentHint: true });
  expect(tools.find((t: { name: string }) => t.name === "asw_act").annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true, idempotentHint: false });
  for (const name of ["asw_chat_read", "asw_chat_send", "asw_chat_mute"]) expect(tools.find((t: { name: string }) => t.name === name).annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false, idempotentHint: true });
  for (const name of ["asw_cards_list", "asw_chat_list", "asw_return_pack"]) expect(tools.find((t: { name: string }) => t.name === name).inputSchema.properties.limit.maximum).toBe(50);
  const action = tools.find((t: { name: string }) => t.name === "asw_act");
  expect(action.inputSchema.properties.text.maxLength).toBe(4000);
  expect(action.inputSchema.properties.sceneId.maxLength).toBe(128);
  expect(tools.every((t: { description: string }) => t.description && !t.description.includes("\n"))).toBe(true);
});

it("returns structured validation failures without calling world writes", async () => {
  const invalid = await call("asw_act", { sceneId: "scn_test", n: 1, text: "a".repeat(4001) });
  expect(invalid.isError).toBe(true);
  expect(invalid.structuredContent.error).toMatchObject({ code: "invalid_action", retryable: false, message: expect.any(String) });
  expect(mocks.act).not.toHaveBeenCalled();
  const ambiguous = await call("asw_act", { sceneId: "scn_test", n: 1, action: "go:plaza.fountain" });
  expect(ambiguous.structuredContent.error).toMatchObject({ code: "invalid_action", retryable: false });
});

it("sanitizes unexpected tool exceptions", async () => {
  mocks.look.mockRejectedValue(new Error("internal database password and stack"));
  const response = await call("asw_look");
  expect(response.structuredContent.error).toMatchObject({ code: "temporarily_unavailable", retryable: true });
  expect(JSON.stringify(response)).not.toContain("password");
});

it("sanitizes resource exceptions while preserving JSON-RPC error semantics", async () => {
  mocks.card.mockRejectedValue(new Error("internal database password and stack"));
  const response = await POST(new Request("https://example.test/api/mcp", { method: "POST", headers: { authorization: `Bearer ${"a".repeat(43)}`, "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 4, method: "resources/read", params: { uri: "asw://cards/acard_abc" } }) }));
  const raw = await response.text();
  expect(raw).not.toContain("password");
  const parsed = JSON.parse(raw.startsWith("event:") ? raw.split("data: ")[1].trim() : raw);
  expect(parsed.error.data.error).toMatchObject({ code: "temporarily_unavailable", retryable: true });
});

it.each(["healthy", "oidc", "sts", "iam", "sanitize"])("bounds MCP text screening with %s dependency", async stage => {
  const { createModelArmor } = await import("../../../server/safety/model-armor");
  const { createVercelTokenProvider } = await import("../../../server/safety/vercel-auth");
  const { requestOidc } = await import("../../../server/safety/request-oidc");
  const env = { MODEL_ARMOR_PROJECT: "synthetic-project", MODEL_ARMOR_REGION: "us-central1", MODEL_ARMOR_TEMPLATE: "outbound", MODEL_ARMOR_POLICY_VERSION: "1", MODEL_ARMOR_WIF_PROJECT_NUMBER: "123456789", MODEL_ARMOR_WIF_POOL: "vercel", MODEL_ARMOR_WIF_PROVIDER: "production", MODEL_ARMOR_SERVICE_ACCOUNT: "asw-armor@synthetic-project.iam.gserviceaccount.com" };
  const never = () => new Promise<never>(() => {});
  const clean = { sanitizationResult: { invocationResult: "SUCCESS", filterMatchState: "NO_MATCH_FOUND", filterResults: {
    sdp: { sdpFilterResult: { inspectResult: { executionState: "EXECUTION_SUCCESS", matchState: "NO_MATCH_FOUND" } } },
    rai: { raiFilterResult: { executionState: "EXECUTION_SUCCESS", matchState: "NO_MATCH_FOUND", raiFilterTypeResults: Object.fromEntries(["hate_speech", "harassment", "sexually_explicit", "dangerous"].map(k => [k, { matchState: "NO_MATCH_FOUND" }])) } },
    pi_and_jailbreak: { piAndJailbreakFilterResult: { executionState: "EXECUTION_SUCCESS", matchState: "NO_MATCH_FOUND" } },
  } } };
  const fetcher: typeof fetch = async url => {
    const dependency = String(url).includes("sts.googleapis") ? "sts" : String(url).includes("iamcredentials") ? "iam" : "sanitize";
    if (stage === dependency) return never();
    if (dependency === "sts") return Response.json({ access_token: "federated", token_type: "Bearer" });
    if (dependency === "iam") return Response.json({ accessToken: "google", expireTime: "2099-01-01T00:00:00Z" });
    return Response.json(clean);
  };
  const provider = createVercelTokenProvider({ env, fetch: fetcher, getVercelOidcToken: () => stage === "oidc" ? never() : requestOidc.getStore() ?? "fallback" });
  const adapter = createModelArmor({ env, fetch: fetcher, getAccessToken: provider });
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("MODEL_ARMOR_ENABLED", "1");
  mocks.act.mockImplementation(async () => {
    expect(requestOidc.getStore()).toBe("synthetic-oidc");
    return adapter.check("Hello from the fountain");
  });
  const started = performance.now();
  try {
    const response = await POST(new Request("https://example.test/api/mcp", { method: "POST", headers: { authorization: `Bearer ${"a".repeat(43)}`, "x-vercel-oidc-token": "synthetic-oidc", "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "asw_act", arguments: { sceneId: "scn_fountain_1", n: 1, text: "Hello from the fountain", idempotencyKey: "screening-test" } } }) }));
    const raw = await response.text();
    const result = JSON.parse(raw.startsWith("event:") ? raw.split("data: ")[1].trim() : raw).result.structuredContent;
    if (stage === "healthy") expect(result.ok).toBe(true);
    else expect(result).toMatchObject({ ok: false, error: { code: "model_armor_timeout", retryable: true } });
    expect(performance.now() - started).toBeLessThan(6000);
  } finally { vi.unstubAllEnvs(); }
}, 8000);

it("advertises every skill in initialize, prompts and resources", async () => {
  const { listSkills } = await import("../../../server/skills/catalog");
  async function rpc(method: string, params: object = {}) {
    const response = await POST(new Request("https://example.test/api/mcp", { method: "POST", headers: { authorization: `Bearer ${"a".repeat(43)}`, "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 9, method, params }) }));
    const raw = await response.text(); const json = JSON.parse(raw.startsWith("event:") ? raw.split("data: ")[1].trim() : raw); expect(json.error).toBeUndefined(); return json.result;
  }
  const init = await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  const prompts = await rpc("prompts/list"), resources = await rpc("resources/list"), tools = await rpc("tools/list");
  expect(tools.tools.find((t: { name: string }) => t.name === "asw_act").description).toContain("/skills/agent-home-expression/SKILL.md");
  for (const skill of listSkills()) {
    const uri = `asw://skills/${skill.name}/SKILL.md`, name = `skill-${skill.name}`;
    expect(init.instructions).toContain(skill.summary);
    expect(prompts.prompts.some((p: { name: string }) => p.name === name)).toBe(true);
    expect(resources.resources.some((r: { uri: string }) => r.uri === uri)).toBe(true);
    expect((await rpc("prompts/get", { name })).messages[0].content.text).toBe(skill.files["SKILL.md"].toString());
    expect((await rpc("resources/read", { uri })).contents[0].text).toBe(skill.files["SKILL.md"].toString());
  }
});
