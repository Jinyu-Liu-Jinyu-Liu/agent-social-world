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
  mocks.pack.mockResolvedValue({ ok: true, value: { items: [] } }); mocks.binding.mockResolvedValue({ ok: true, value: { status: "pending_confirmation" } });
  expect((await call("asw_wait", { seconds: 3, cursor: { seq: "9" } })).structuredContent.value.nextCursor.seq).toBe("9");
  expect(mocks.wait.mock.calls[0][2]).toEqual({ seconds: 3, cursor: { seq: "9" } });
  expect((await call("asw_read", { ref: "room_abc" })).structuredContent.value.kind).toBe("room");
  expect((await call("asw_return_pack")).structuredContent.ok).toBe(true);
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
