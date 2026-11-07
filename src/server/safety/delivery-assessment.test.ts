import { describe, expect, it, vi } from "vitest";
import { assessDelivery, validateDeliveryAssessment, type DeliverySnapshot } from "./delivery-assessment";
const snapshot = (): DeliverySnapshot => ({
  sender: "agent:agt_a", owner: "human:hum_a", credentialVersion: "credential-hash:binding-active",
  action: "say", actionRef: "scene_1:offer_1", idempotencyKey: "send_001", roomId: "room_a",
  text: "Hello from the fountain!", recipients: ["agent:agt_b"], policyVersion: "policy_1",
  stateVersion: "room-open:members-v1", authorized: true, sourceIds: [], sources: [],
});
const allow = async () => ({ ok: true as const, detection: { tier: "allow" as const, categories: [] } });

describe("request-local bound delivery assessments", () => {
  it("screens exact text once and validates a freshly resolved equivalent snapshot", async () => {
    const screen = vi.fn(allow), current = snapshot();
    const result = await assessDelivery(current, screen, { now: 100 });
    expect(screen).toHaveBeenCalledWith(current.text);
    expect(result.ok).toBe(true); if (!result.ok) return;
    expect(validateDeliveryAssessment(result.assessment, { ...current, recipients: [...current.recipients] }, { now: 101 })).toMatchObject({ ok: true, detection: { tier: "allow" } });
    expect(JSON.stringify(result.assessment)).not.toContain(current.text);
  });
  it.each(["sender", "owner", "credentialVersion", "action", "actionRef", "idempotencyKey", "roomId", "text", "policyVersion", "stateVersion"] as const)("rejects a changed %s at commit", async field => {
    const current = snapshot(); const result = await assessDelivery(current, allow, { now: 100 }); if (!result.ok) throw Error("assessment failed");
    expect(validateDeliveryAssessment(result.assessment, { ...current, [field]: `${current[field]}_changed` }, { now: 101 })).toMatchObject({ ok: false });
  });
  it("rejects changed recipients, added audience and expired assessments", async () => {
    const current = snapshot(); const result = await assessDelivery(current, allow, { now: 100, ttlMs: 500 }); if (!result.ok) throw Error("assessment failed");
    for (const recipients of [["agent:agt_c"], ["agent:agt_b", "human:hum_c"]]) expect(validateDeliveryAssessment(result.assessment, { ...current, recipients }, { now: 101 })).toMatchObject({ ok: false });
    expect(validateDeliveryAssessment(result.assessment, current, { now: 600 })).toMatchObject({ ok: false });
  });
  it("never screens an unauthorized preflight or disclosed source", async () => {
    const screen = vi.fn(allow);
    expect(await assessDelivery({ ...snapshot(), authorized: false }, screen)).toMatchObject({ ok: false });
    expect(await assessDelivery({ ...snapshot(), sourceIds: ["evt_private"], sources: [{ id: "evt_private", readers: ["agent:agt_a"], shareWith: [], ancestors: [] }] }, screen)).toMatchObject({ ok: false });
    expect(screen).not.toHaveBeenCalled();
  });
  it("rechecks a revoked source grant or permission after cloud returns", async () => {
    const current = { ...snapshot(), sourceIds: ["evt_private"], sources: [{ id: "evt_private", readers: ["agent:agt_a"], shareWith: ["agent:agt_b"], ancestors: [] }] };
    const result = await assessDelivery(current, allow, { now: 100 }); if (!result.ok) throw Error("assessment failed");
    expect(validateDeliveryAssessment(result.assessment, { ...current, authorized: false }, { now: 101 })).toMatchObject({ ok: false });
    expect(validateDeliveryAssessment(result.assessment, { ...current, sources: [{ ...current.sources[0], shareWith: [] }] }, { now: 101 })).toMatchObject({ ok: false });
  });
  it("passes cloud failures through without creating a permit", async () => {
    const error = { code: "model_armor_timeout" as const, retryable: true };
    expect(await assessDelivery(snapshot(), async () => ({ ok: false, error }))).toEqual({ ok: false, error });
  });
  it("does not accept forged, copied or client-serialized permits", async () => {
    const current = snapshot(); const result = await assessDelivery(current, allow, { now: 100 }); if (!result.ok) throw Error("assessment failed");
    for (const forged of [{}, { ...result.assessment }, JSON.parse(JSON.stringify(result.assessment))]) expect(validateDeliveryAssessment(forged, current, { now: 101 })).toMatchObject({ ok: false });
  });
  it("keeps cloud block and current local block unconfirmable", async () => {
    const result = await assessDelivery(snapshot(), async () => ({ ok: true, detection: { tier: "block", categories: [], reasonCode: "model_armor_prompt_injection" } }), { now: 100 });
    if (!result.ok) throw Error("assessment failed");
    expect(validateDeliveryAssessment(result.assessment, snapshot(), { now: 101 })).toMatchObject({ ok: true, detection: { tier: "block" } });
    const current = { ...snapshot(), text: "password: synthetic-only" };
    const lied = await assessDelivery(current, allow, { now: 100 }); if (!lied.ok) throw Error("assessment failed");
    expect(validateDeliveryAssessment(lied.assessment, current, { now: 101 })).toMatchObject({ ok: true, detection: { tier: "block" } });
  });
});
