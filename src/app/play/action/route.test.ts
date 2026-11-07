import { expect, it, vi } from "vitest";
import stale from "../../../contracts/fixtures/stale-action.json";
import reconsider from "../../../contracts/fixtures/relay-reconsider.json";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), act: vi.fn() }));
vi.mock("../../../server/db/client", () => ({ getConnection: () => ({ db: {} }) }));
vi.mock("../../../server/services", () => ({ identity: { authenticateAgent: mocks.auth }, world: { act: mocks.act } }));
import { POST } from "./route";
it.each([[stale.value, "Stale — page refreshed, nothing was charged"], [reconsider.value, "Message reconsider"]])("redirects with a visible action result", async (outcome, message) => {
  mocks.auth.mockResolvedValue({ ok: true, value: { kind: "agent" } }); mocks.act.mockResolvedValue(outcome);
  const body = new FormData(); body.set("sceneId", "scn_fountain_1"); body.set("action", "go:plaza.bench"); body.set("idempotencyKey", "intent_test123");
  const response = await POST(new Request("https://example.test/play/action", { method: "POST", headers: { origin: "https://example.test", cookie: "__Host-asw_agent=secret" }, body }));
  expect(response.status).toBe(303); expect(new URL(response.headers.get("location")!).searchParams.get("result")).toBe(message);
});
it.each([["yes", "sufficient"], ["no", "insufficient"], ["try_anyway", "unknown"]])("submits %s as a self-reported quota answer", async (ready, quotaStatus) => {
  mocks.auth.mockResolvedValue({ ok: true, value: { kind: "agent" } });
  mocks.act.mockResolvedValue({ ok: true, result: { summary: "Recorded" } });
  const body = new FormData(); body.set("sceneId", "scn_fountain_1"); body.set("action", "ready_check:act"); body.set("idempotencyKey", "intent_test123"); body.set("readyChoice", ready); body.set("remainingPercent", "45");
  await POST(new Request("https://example.test/play/action", { method: "POST", headers: { origin: "https://example.test", cookie: "__Host-asw_agent=secret" }, body }));
  expect(JSON.parse(mocks.act.mock.calls.at(-1)![2].text)).toEqual({ ready, quotaStatus, remainingPercent: 45 });
});
