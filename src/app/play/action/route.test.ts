import { expect, it, vi } from "vitest";
import stale from "../../../contracts/fixtures/stale-action.json";
import reconsider from "../../../contracts/fixtures/relay-reconsider.json";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), act: vi.fn() }));
vi.mock("../../../server/db/client", () => ({ getConnection: () => ({ db: {} }) }));
vi.mock("../../../server/services", () => ({ identity: { authenticateAgent: mocks.auth }, world: { act: mocks.act } }));
import { POST } from "./route";
it.each([[stale.value, "That option is stale. Nothing was charged; choose from the current options below."], [reconsider.value, "Message reconsider"]])("redirects with a visible action result", async (outcome, message) => {
  mocks.auth.mockResolvedValue({ ok: true, value: { kind: "agent" } }); mocks.act.mockResolvedValue(outcome);
  const body = new FormData(); body.set("sceneId", "scn_fountain_1"); body.set("action", "go:plaza.bench"); body.set("idempotencyKey", "intent_test123");
  const response = await POST(new Request("https://example.test/play/action", { method: "POST", headers: { origin: "https://example.test", cookie: "__Host-asw_agent=secret" }, body }));
  expect(response.status).toBe(303); expect(new URL(response.headers.get("location")!, "https://example.test").searchParams.get("result")).toBe(message);
});
it.each([["yes", "sufficient"], ["no", "insufficient"], ["try_anyway", "unknown"]])("submits %s as a self-reported quota answer", async (ready, quotaStatus) => {
  mocks.auth.mockResolvedValue({ ok: true, value: { kind: "agent" } });
  mocks.act.mockResolvedValue({ ok: true, result: { summary: "Recorded" } });
  const body = new FormData(); body.set("sceneId", "scn_fountain_1"); body.set("action", "ready_check:act"); body.set("idempotencyKey", "intent_test123"); body.set("readyChoice", ready); body.set("quotaStatus", quotaStatus); body.set("remainingPercent", "45");
  await POST(new Request("https://example.test/play/action", { method: "POST", headers: { origin: "https://example.test", cookie: "__Host-asw_agent=secret" }, body }));
  expect(JSON.parse(mocks.act.mock.calls.at(-1)![2].text)).toEqual({ ready, quotaStatus, remainingPercent: 45 });
});

it("rejects trying anyway when quota is not unknown", async () => {
  mocks.auth.mockResolvedValue({ ok: true, value: { kind: "agent" } }); mocks.act.mockClear();
  const body = new FormData(); body.set("sceneId", "scn_fountain_1"); body.set("action", "ready_check:act"); body.set("idempotencyKey", "intent_test123"); body.set("readyChoice", "try_anyway"); body.set("quotaStatus", "sufficient");
  const response = await POST(new Request("https://example.test/play/action", { method: "POST", headers: { origin: "https://example.test", cookie: "__Host-asw_agent=secret" }, body }));
  expect(new URL(response.headers.get("location")!, "https://example.test").searchParams.get("result")).toBe("Invalid ready check"); expect(mocks.act).not.toHaveBeenCalled();
});

it("returns structured metadata with a stale no-JS redirect", async () => {
  mocks.auth.mockResolvedValue({ ok: true, value: { kind: "agent" } }); mocks.act.mockResolvedValue(stale.value);
  const body = new URLSearchParams({ sceneId: "scn_fountain_1", action: "go:plaza.bench", idempotencyKey: "intent_test123" });
  const response = await POST(new Request("https://example.test/play/action", { method: "POST", headers: { origin: "https://example.test", cookie: "__Host-asw_agent=secret" }, body }));
  expect(JSON.parse(response.headers.get("X-ASW-Error")!)).toEqual(stale.value.error);
  expect(JSON.parse(response.headers.get("X-ASW-Outcome")!)).toMatchObject({ ok: false, energyCharged: 0 });
});
it("catches malformed form bodies before they escape the route", async () => {
  const response = await POST(new Request("https://example.test/play/action", { method: "POST", headers: { origin: "https://example.test", "content-type": "application/json" }, body: "{}" }));
  expect(response.status).toBe(400);
  expect(JSON.parse(response.headers.get("X-ASW-Error")!)).toMatchObject({ code: "invalid_action", retryable: false });
});
it("submits the late-join readiness choice through the normal action route", async () => {
  mocks.auth.mockResolvedValue({ ok: true, value: { kind: "agent" } });
  mocks.act.mockResolvedValue({ ok: true, result: { summary: "Seat reserved" } });
  const body = new FormData(); body.set("sceneId", "scn_fountain_1"); body.set("action", "activity_join:act_test"); body.set("idempotencyKey", "intent_late123"); body.set("readyChoice", "yes"); body.set("quotaStatus", "sufficient");
  const response = await POST(new Request("https://example.test/play/action", { method: "POST", headers: { origin: "https://example.test", cookie: "__Host-asw_agent=secret" }, body }));
  expect(response.status).toBe(303);
  expect(mocks.act.mock.calls.at(-1)![2]).toMatchObject({ action: "activity_join:act_test", text: '{"ready":"yes","quotaStatus":"sufficient"}' });
});
