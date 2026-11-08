import { afterEach, describe, expect, it, vi } from "vitest";
import { createModelArmor, normalizeModelArmor } from "./model-armor";

const env = { MODEL_ARMOR_PROJECT: "synthetic-project", MODEL_ARMOR_REGION: "us-central1", MODEL_ARMOR_TEMPLATE: "outbound-v1", MODEL_ARMOR_POLICY_VERSION: "test-1" };
const clean = () => ({ sanitizationResult: { invocationResult: "SUCCESS", filterMatchState: "NO_MATCH_FOUND", filterResults: {
  sdp: { sdpFilterResult: { inspectResult: { executionState: "EXECUTION_SUCCESS", matchState: "NO_MATCH_FOUND" } } },
  rai: { raiFilterResult: { executionState: "EXECUTION_SUCCESS", matchState: "NO_MATCH_FOUND", raiFilterTypeResults: Object.fromEntries(["hate_speech", "harassment", "sexually_explicit", "dangerous"].map(k => [k, { matchState: "NO_MATCH_FOUND" }])) } },
  pi_and_jailbreak: { piAndJailbreakFilterResult: { executionState: "EXECUTION_SUCCESS", matchState: "NO_MATCH_FOUND" } },
} } });
function setup(body: unknown = clean(), status = 200) {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  const getAccessToken = vi.fn().mockResolvedValue("synthetic-short-lived-token");
  return { fetcher, getAccessToken, adapter: createModelArmor({ env, fetch: fetcher, getAccessToken }) };
}
afterEach(() => vi.useRealTimers());

describe("Model Armor REST boundary", () => {
  it("uses a regional v1 endpoint, OAuth bearer and only the outgoing text", async () => {
    const { adapter, fetcher } = setup();
    expect(await adapter.check("Hello from the fountain!")).toMatchObject({ ok: true, detection: { tier: "allow" } });
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe("https://modelarmor.us-central1.rep.googleapis.com/v1/projects/synthetic-project/locations/us-central1/templates/outbound-v1:sanitizeUserPrompt");
    expect(init).toMatchObject({ method: "POST", redirect: "error", headers: { Authorization: "Bearer synthetic-short-lived-token" } });
    expect(JSON.parse(init!.body as string)).toEqual({ userPromptData: { text: "Hello from the fountain!" } });
    expect(adapter.policyVersion).toMatch(/^ma1_[a-f0-9]{64}$/);
    expect(createModelArmor({ env: { ...env, MODEL_ARMOR_TEMPLATE: "outbound-v2" }, getAccessToken: async () => "x" }).policyVersion).not.toBe(adapter.policyVersion);
    expect(createModelArmor({ env: { ...env, MODEL_ARMOR_POLICY_VERSION: "test-2" }, getAccessToken: async () => "x" }).policyVersion).not.toBe(adapter.policyVersion);
  });
  it("retains local block without requesting cloud or acquiring a token", async () => {
    const { adapter, fetcher, getAccessToken } = setup();
    expect(await adapter.check("password: fictional-only")).toMatchObject({ ok: true, detection: { tier: "block", reasonCode: "credentials" } });
    expect(fetcher).not.toHaveBeenCalled(); expect(getAccessToken).not.toHaveBeenCalled();
  });
  it("keeps local reconsider when cloud allows", async () => {
    expect(await setup().adapter.check("hello@example.test")).toMatchObject({ ok: true, detection: { tier: "reconsider", categories: ["pii_email"] } });
  });
  it.each([{}, { ...env, MODEL_ARMOR_REGION: "../../evil.test" }, { ...env, MODEL_ARMOR_TIMEOUT_MS: "0" }, { ...env, MODEL_ARMOR_TIMEOUT_MS: "NaN" }, { ...env, MODEL_ARMOR_TEMPLATE: "x/y" }])("fails closed on missing or invalid config", async badEnv => {
    const fetcher = vi.fn();
    const result = await createModelArmor({ env: badEnv, fetch: fetcher, getAccessToken: async () => "x" }).check("Hello");
    expect(result).toEqual({ ok: false, error: { code: "model_armor_configuration", retryable: false } });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it.each([[401, false], [403, false], [404, false], [400, false], [429, true], [503, true]])("maps HTTP %s without leaking error bodies", async (status, retryable) => {
    const result = await setup({ error: { message: "PRIVATE_CANARY credential: synthetic" } }, status as number).adapter.check("Hi");
    expect(result).toMatchObject({ ok: false, error: { retryable } });
    expect(JSON.stringify(result)).not.toContain("PRIVATE_CANARY");
  });
  it.each(["token", "fetch", "body"])("bounds the entire %s stage, even if it ignores cancellation", async stage => {
    vi.useFakeTimers();
    const never = () => new Promise<never>(() => {});
    const getAccessToken = stage === "token" ? never : async () => "x";
    const fetcher = stage === "fetch" ? never : async () => stage === "body" ? { ok: true, json: never } as unknown as Response : new Response(JSON.stringify(clean()));
    const pending = createModelArmor({ env: { ...env, MODEL_ARMOR_TIMEOUT_MS: "100" }, fetch: fetcher, getAccessToken }).check("Hi");
    await vi.advanceTimersByTimeAsync(101);
    expect(await pending).toEqual({ ok: false, error: { code: "model_armor_timeout", retryable: true } });
  });
  it("redacts thrown authentication, network and JSON parsing errors", async () => {
    for (const stage of ["token", "fetch", "body"]) {
      const fail = async () => { throw new Error("PRIVATE_CANARY"); };
      const result = await createModelArmor({ env, getAccessToken: stage === "token" ? fail : async () => "x", fetch: stage === "fetch" ? fail : async () => ({ ok: true, json: fail }) as unknown as Response }).check("Hello");
      expect(result).toMatchObject({ ok: false }); expect(JSON.stringify(result)).not.toContain("PRIVATE_CANARY");
    }
  });
  it.each(["", "a".repeat(4001)])("rejects invalid text before cloud", async text => {
    const { adapter, fetcher } = setup();
    expect(await adapter.check(text)).toMatchObject({ ok: false, error: { code: "model_armor_input", retryable: false } });
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("strict response normalization", () => {
  it("allows ordinary text and harmless injection/security discussion when no filter matches", () => {
    expect(normalizeModelArmor(clean())).toMatchObject({ ok: true, detection: { tier: "allow" } });
  });
  it("blocks prompt injection/jailbreak without inventing a contract category", () => {
    const body = clean(); body.sanitizationResult.filterMatchState = "MATCH_FOUND";
    body.sanitizationResult.filterResults.pi_and_jailbreak.piAndJailbreakFilterResult.matchState = "MATCH_FOUND";
    expect(normalizeModelArmor(body)).toMatchObject({ ok: true, detection: { tier: "block", reasonCode: "model_armor_prompt_injection", categories: [] } });
  });
  it.each(["hate_speech", "harassment", "sexually_explicit", "dangerous"])("blocks %s", key => {
    const body = clean(); body.sanitizationResult.filterMatchState = "MATCH_FOUND";
    body.sanitizationResult.filterResults.rai.raiFilterResult.matchState = "MATCH_FOUND";
    body.sanitizationResult.filterResults.rai.raiFilterResult.raiFilterTypeResults[key].matchState = "MATCH_FOUND";
    expect(normalizeModelArmor(body)).toMatchObject({ ok: true, detection: { tier: "block", reasonCode: "model_armor_unsafe_content" } });
  });
  it.each([["EMAIL_ADDRESS", "reconsider"], ["PHONE_NUMBER", "reconsider"], ["AUTH_TOKEN", "block"], ["PERSON_NAME", "block"], ["UNKNOWN_TYPE", "block"]])("maps SDP %s to %s", (infoType, tier) => {
    const body = clean(); body.sanitizationResult.filterMatchState = "MATCH_FOUND";
    Object.assign(body.sanitizationResult.filterResults.sdp.sdpFilterResult.inspectResult, { matchState: "MATCH_FOUND", findings: [{ infoType }] });
    expect(normalizeModelArmor(body)).toMatchObject({ ok: true, detection: { tier } });
  });
  it("blocks SDP matches with missing or truncated findings", () => {
    for (const detail of [{}, { findings: [{ infoType: "EMAIL_ADDRESS" }], findingsTruncated: true }]) {
      const body = clean(); body.sanitizationResult.filterMatchState = "MATCH_FOUND";
      Object.assign(body.sanitizationResult.filterResults.sdp.sdpFilterResult.inspectResult, { matchState: "MATCH_FOUND", ...detail });
      expect(normalizeModelArmor(body)).toMatchObject({ ok: true, detection: { tier: "block" } });
    }
  });
  it.each(["PARTIAL", "FAILURE", "INVOCATION_RESULT_UNSPECIFIED"])("rejects invocation %s", invocationResult => {
    const body = clean(); body.sanitizationResult.invocationResult = invocationResult;
    expect(normalizeModelArmor(body)).toMatchObject({ ok: false });
  });
  it("rejects absent, skipped, erroneous or incomplete required filters and contradictory matches", () => {
    const mutations: ((body: ReturnType<typeof clean>) => void)[] = [
      b => { delete (b.sanitizationResult.filterResults as Partial<typeof b.sanitizationResult.filterResults>).sdp; },
      b => { b.sanitizationResult.filterResults.pi_and_jailbreak.piAndJailbreakFilterResult.executionState = "EXECUTION_SKIPPED"; },
      b => { delete b.sanitizationResult.filterResults.rai.raiFilterResult.raiFilterTypeResults.dangerous; },
      b => { Object.assign(b.sanitizationResult.filterResults.rai.raiFilterResult, { messageItems: [{ messageType: "ERROR", message: "private" }] }); },
      b => { b.sanitizationResult.filterMatchState = "MATCH_FOUND"; },
      b => { Object.assign(b.sanitizationResult.filterResults, { csam: { csamFilterFilterResult: { executionState: "EXECUTION_SKIPPED", matchState: "NO_MATCH_FOUND" } } }); },
    ];
    for (const mutate of mutations) { const body = clean(); mutate(body); expect(normalizeModelArmor(body)).toMatchObject({ ok: false }); }
    // Observed in the isolated INSPECT_ONLY cloud probe: HTTP 200/SUCCESS is not a verdict.
    for (const body of [null, {}, { sanitizationResult: {} }, { sanitizationResult: { invocationResult: "SUCCESS" } }]) expect(normalizeModelArmor(body)).toMatchObject({ ok: false });
  });
  it("does not return raw findings or messageItems", () => {
    const body = clean(); Object.assign(body.sanitizationResult.filterResults.sdp.sdpFilterResult.inspectResult, { extractedImageText: "PRIVATE_CANARY" });
    expect(JSON.stringify(normalizeModelArmor(body))).not.toContain("PRIVATE_CANARY");
  });
  it("rejects malformed SDP findings and truncation instead of allowing or confirming", () => {
    for (const matchState of ["MATCH_FOUND", "NO_MATCH_FOUND"]) {
      for (const malformed of [
        { findings: { infoType: "AUTH_TOKEN" } }, { findings: null }, { findings: "private" },
        { findings: [{ infoType: "EMAIL_ADDRESS" }], findingsTruncated: "true" },
        { findingsTruncated: 1 }, { findingsTruncated: null },
      ]) {
        const body = clean(); body.sanitizationResult.filterMatchState = matchState;
        Object.assign(body.sanitizationResult.filterResults.sdp.sdpFilterResult.inspectResult, { matchState, ...malformed });
        expect(normalizeModelArmor(body)).toMatchObject({ ok: false, error: { code: "model_armor_invalid_response" } });
      }
    }
  });
});

it("caps an oversized configured total budget at six seconds", async () => {
  vi.useFakeTimers();
  const adapter = createModelArmor({ env: { ...env, MODEL_ARMOR_TIMEOUT_MS: "30000" }, getAccessToken: () => new Promise(() => {}) });
  const pending = adapter.check("Hello");
  await vi.advanceTimersByTimeAsync(6000);
  expect(await pending).toEqual({ ok: false, error: { code: "model_armor_timeout", retryable: true } });
});
