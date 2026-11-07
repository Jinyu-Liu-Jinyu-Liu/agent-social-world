import { createHash } from "node:crypto";
import { timedArmorStage } from "./armor-timing";
import { armorCall } from "./armor-timeout";
import { detectOutgoing, POLICY_VERSION, type Detection } from "./detector";

/** Internal errors: JL must map these into the shared API contract before rollout. */
export type ArmorErrorCode = "model_armor_configuration" | "model_armor_authentication" | "model_armor_unavailable" | "model_armor_timeout" | "model_armor_partial_failure" | "model_armor_invalid_response" | "model_armor_input";
export type ArmorResult = { ok: true; detection: Detection } | { ok: false; error: { code: ArmorErrorCode; retryable: boolean } };
export type AccessTokenProvider = (signal: AbortSignal) => Promise<string>;
/** Authentication providers expose only this allowlisted metadata, never causes. */
export class ArmorAccessTokenError extends Error {
  constructor(readonly code: "model_armor_configuration" | "model_armor_authentication" | "model_armor_unavailable" | "model_armor_timeout", readonly retryable: boolean) { super(code); this.name = "ArmorAccessTokenError"; }
}
type Env = Readonly<Record<string, string | undefined>>;
const failure = (code: ArmorErrorCode, retryable: boolean): ArmorResult => ({ ok: false, error: { code, retryable } });
const invalid = () => failure("model_armor_invalid_response", false);
const record = (value: unknown): Record<string, unknown> | undefined => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const matched = (value: unknown) => value === "MATCH_FOUND" || value === "NO_MATCH_FOUND";
const raiTypes = ["hate_speech", "harassment", "sexually_explicit", "dangerous"] as const;
const contactTypes = { EMAIL_ADDRESS: "pii_email", PHONE_NUMBER: "pii_phone", STREET_ADDRESS: "pii_address" } as const;

/** Parse only decision fields; never propagate findings, transformed text or service prose. */
export function normalizeModelArmor(body: unknown): ArmorResult {
  const result = record(record(body)?.sanitizationResult);
  if (!result) return invalid();
  if (result.invocationResult === "PARTIAL" || result.invocationResult === "FAILURE") return failure("model_armor_partial_failure", true);
  if (result.invocationResult !== "SUCCESS" || !matched(result.filterMatchState)) return invalid();
  const filters = record(result.filterResults);
  if (!filters) return invalid();
  if (!["sdp", "rai", "pi_and_jailbreak"].every(key => Object.hasOwn(filters, key))) return failure("model_armor_configuration", false);
  const states: Record<string, Record<string, unknown>> = {};
  const wrappers: Record<string, string> = { sdp: "sdpFilterResult", rai: "raiFilterResult", pi_and_jailbreak: "piAndJailbreakFilterResult", csam: "csamFilterFilterResult", malicious_uris: "maliciousUriFilterResult", virus_scan: "virusScanFilterResult" };
  for (const [key, value] of Object.entries(filters)) {
    const wrapper = record(value);
    if (!wrappers[key] || !wrapper || Object.keys(wrapper).length !== 1) return invalid();
    let state = record(wrapper[wrappers[key]]);
    // This adapter requires SDP inspection, preserving the exact authored message.
    if (key === "sdp") {
      if (!state || !record(state.inspectResult) || state.deidentifyResult || state.redactResult) return failure("model_armor_configuration", false);
      state = record(state.inspectResult);
    }
    if (!state || !matched(state.matchState)) return invalid();
    if (state.executionState !== "EXECUTION_SUCCESS") return failure("model_armor_partial_failure", true);
    if (state.messageItems !== undefined && (!Array.isArray(state.messageItems) || state.messageItems.some(item => record(item)?.messageType !== "INFO" && record(item)?.messageType !== "WARNING"))) return failure("model_armor_partial_failure", true);
    states[key] = state;
  }
  if (states.sdp.findingsTruncated !== undefined && typeof states.sdp.findingsTruncated !== "boolean") return invalid();
  if (states.sdp.findings !== undefined && (!Array.isArray(states.sdp.findings) || states.sdp.findings.some(item => {
    const finding = record(item);
    return !finding || typeof finding.infoType !== "string" || !finding.infoType;
  }))) return invalid();
  const rai = record(states.rai.raiFilterTypeResults);
  if (!rai || !raiTypes.every(key => matched(record(rai[key])?.matchState)) || Object.keys(rai).some(key => !raiTypes.includes(key as typeof raiTypes[number]))) return failure("model_armor_configuration", false);
  if ((states.rai.matchState === "MATCH_FOUND") !== raiTypes.some(key => record(rai[key])?.matchState === "MATCH_FOUND")) return invalid();
  const anyMatch = Object.values(states).some(state => state.matchState === "MATCH_FOUND");
  if ((result.filterMatchState === "MATCH_FOUND") !== anyMatch) return invalid();
  if (states.pi_and_jailbreak.matchState === "MATCH_FOUND") return { ok: true, detection: { tier: "block", categories: [], reasonCode: "model_armor_prompt_injection" } };
  if (states.rai.matchState === "MATCH_FOUND" || states.csam?.matchState === "MATCH_FOUND") {
    const categories: Detection["categories"] = [];
    if (record(rai.sexually_explicit)?.matchState === "MATCH_FOUND" || states.csam?.matchState === "MATCH_FOUND") categories.push("sexual");
    if (record(rai.harassment)?.matchState === "MATCH_FOUND" || record(rai.hate_speech)?.matchState === "MATCH_FOUND") categories.push("harassment");
    return { ok: true, detection: { tier: "block", categories, reasonCode: "model_armor_unsafe_content" } };
  }
  if (states.malicious_uris?.matchState === "MATCH_FOUND" || states.virus_scan?.matchState === "MATCH_FOUND") return { ok: true, detection: { tier: "block", categories: [], reasonCode: "model_armor_malicious_content" } };
  if (states.sdp.matchState === "MATCH_FOUND") {
    const findings = states.sdp.findings;
    const knownContacts = states.sdp.findingsTruncated !== true && Array.isArray(findings) && findings.length > 0 && findings.every(item => {
      const type = record(item)?.infoType;
      return typeof type === "string" && Object.hasOwn(contactTypes, type);
    });
    if (!knownContacts) return { ok: true, detection: { tier: "block", categories: [], reasonCode: "model_armor_sensitive_data" } };
    const categories = [...new Set(findings.map(item => contactTypes[record(item)!.infoType as keyof typeof contactTypes]))];
    return { ok: true, detection: { tier: "reconsider", categories, reasonCode: "model_armor_contact_data" } };
  }
  // Contradictory inspection detail must not produce an allow verdict.
  if (Array.isArray(states.sdp.findings) && states.sdp.findings.length || states.sdp.findingsTruncated === true) return invalid();
  return { ok: true, detection: { tier: "allow", categories: [] } };
}

function configuration(env: Env) {
  const project = env.MODEL_ARMOR_PROJECT, region = env.MODEL_ARMOR_REGION, template = env.MODEL_ARMOR_TEMPLATE, revision = env.MODEL_ARMOR_POLICY_VERSION;
  const timeout = env.MODEL_ARMOR_TIMEOUT_MS === undefined ? 5000 : Number(env.MODEL_ARMOR_TIMEOUT_MS);
  if (!project || !/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(project) || !region || !/^[a-z][a-z0-9-]{0,62}$/.test(region) || region === "global" || !template || !/^[A-Za-z0-9_][A-Za-z0-9_-]{0,62}$/.test(template) || !revision || !/^[A-Za-z0-9_.-]{1,80}$/.test(revision) || !Number.isInteger(timeout) || timeout < 1 || timeout > 30000) return undefined;
  const policyVersion = `ma1_${createHash("sha256").update(JSON.stringify([POLICY_VERSION, "armor-normalization-1", project, region, template, revision])).digest("hex")}`;
  return { timeout: Math.min(timeout, 6000), policyVersion, endpoint: `https://modelarmor.${region}.rep.googleapis.com/v1/projects/${project}/locations/${region}/templates/${template}:sanitizeUserPrompt` };
}

/** Server-only boundary. Supply short-lived OAuth through WIF/ADC; never agent credentials.
 * No DB handle, retry, logging, delivery, confirmation or fail-open mode exists here.
 */
export function createModelArmor(options: { env?: Env; getAccessToken: AccessTokenProvider; fetch?: typeof fetch }) {
  const config = configuration(options.env ?? process.env);
  const fetcher = options.fetch ?? fetch;
  return {
    policyVersion: config?.policyVersion,
    async check(text: string): Promise<ArmorResult> {
      if (typeof text !== "string" || !text.trim() || [...text].length > 4000) return failure("model_armor_input", false);
      const local = detectOutgoing(text);
      if (local.tier === "block") return { ok: true, detection: local };
      if (!config) return failure("model_armor_configuration", false);
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const expired = new Promise<ArmorResult>(resolve => {
        timer = setTimeout(() => { resolve(failure("model_armor_timeout", true)); controller.abort(); }, config.timeout);
      });
      const run = async (): Promise<ArmorResult> => {
        let token: string;
        try { token = await options.getAccessToken(controller.signal); }
        catch (error) { return error instanceof ArmorAccessTokenError ? failure(error.code, error.retryable) : failure("model_armor_authentication", false); }
        if (typeof token !== "string" || !token || /\s/.test(token)) return failure("model_armor_authentication", false);
        // A late token resolution after timeout must not start a new network request.
        if (controller.signal.aborted) return failure("model_armor_timeout", true);
        let screened: { response: Response; body: unknown };
        try {
          screened = await timedArmorStage("armor_sanitize", () => armorCall(controller.signal, async signal => {
            const response = await fetcher(config.endpoint, { method: "POST", redirect: "error", signal, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ userPromptData: { text } }) });
            if (!response.ok) return { response, body: undefined };
            try { return { response, body: await response.json() as unknown }; }
            catch { return { response, body: undefined }; }
          }));
        } catch (error) { return error instanceof ArmorAccessTokenError ? failure(error.code, error.retryable) : failure("model_armor_unavailable", true); }
        const { response, body } = screened;
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) return failure("model_armor_authentication", false);
          if (response.status === 429 || response.status >= 500) return failure("model_armor_unavailable", true);
          return failure("model_armor_configuration", false);
        }
        const cloud = normalizeModelArmor(body);
        if (!cloud.ok) return cloud;
        const categories = [...new Set([...local.categories, ...cloud.detection.categories])];
        const detection = cloud.detection.tier === "block" || local.tier === "allow" ? cloud.detection : local;
        return { ok: true, detection: { ...detection, categories } };
      };
      try { return await Promise.race([run(), expired]); }
      finally { clearTimeout(timer); }
    },
  };
}
