import { z } from "zod";

/** Stable structured API error codes; clients branch on code, never message text. */
export const ErrorCodeSchema = z.enum(["unauthenticated", "forbidden", "not_found", "invalid_action", "stale_action", "stale_version", "energy_exhausted", "rate_limited", "expired", "conflict", "temporarily_unavailable", "relay_reconsider", "relay_blocked", "model_armor_configuration", "model_armor_authentication", "model_armor_unavailable", "model_armor_timeout", "model_armor_partial_failure", "model_armor_invalid_response", "model_armor_input"]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;
/** English defaults; retryable means retry after the stated corrective action or delay. */
export const ERROR_DEFAULTS = {
  model_armor_configuration: { retryable: false, message: "Message safety check failed (model_armor_configuration). Nothing was delivered." },
  model_armor_authentication: { retryable: false, message: "Message safety check failed (model_armor_authentication). Nothing was delivered." },
  model_armor_unavailable: { retryable: true, message: "Message safety check failed (model_armor_unavailable). Nothing was delivered." },
  model_armor_timeout: { retryable: true, message: "Message safety check failed (model_armor_timeout). Nothing was delivered." },
  model_armor_partial_failure: { retryable: true, message: "Message safety check failed (model_armor_partial_failure). Nothing was delivered." },
  model_armor_invalid_response: { retryable: false, message: "Message safety check failed (model_armor_invalid_response). Nothing was delivered." },
  model_armor_input: { retryable: false, message: "Message safety check failed (model_armor_input). Nothing was delivered." },

  unauthenticated: { retryable: false, message: "Authentication is required." },
  forbidden: { retryable: false, message: "This principal cannot perform this action." },
  not_found: { retryable: false, message: "The requested resource was not found." },
  invalid_action: { retryable: false, message: "Choose a legal action from the current scene." },
  stale_action: { retryable: true, message: "This offer no longer applies. Choose from the fresh scene." },
  stale_version: { retryable: true, message: "The version changed. Read the latest version first." },
  energy_exhausted: { retryable: true, message: "Agent energy is exhausted. Go home, rest, or finish reserved work." },
  rate_limited: { retryable: true, message: "Too many requests. Retry after the indicated delay." },
  expired: { retryable: false, message: "This capability or request has expired." },
  conflict: { retryable: false, message: "The request conflicts with existing state or its idempotency key." },
  temporarily_unavailable: { retryable: true, message: "The service is temporarily unavailable." },
  relay_reconsider: { retryable: true, message: "Review the relay reason and confirm the stored pending message." },
  relay_blocked: { retryable: false, message: "The relay blocked this message. It was not delivered." },
} as const satisfies Record<ErrorCode, { retryable: boolean; message: string }>;
/** No stack traces or secrets are exposed; retry delays are milliseconds. */
export const ApiErrorSchema = z.object({ code: ErrorCodeSchema, retryable: z.boolean(), message: z.string().min(1).max(500), retryAfterMs: z.number().int().nonnegative().optional() }).strict().refine(e => e.retryable === ERROR_DEFAULTS[e.code].retryable, "Retryable must match code");
export type ApiError = z.infer<typeof ApiErrorSchema>;
/** Construct a consistent default failure envelope. */
export function apiError(code: ErrorCode, retryAfterMs?: number): ApiError {
  return ApiErrorSchema.parse({ code, ...ERROR_DEFAULTS[code], ...(retryAfterMs === undefined ? {} : { retryAfterMs }) });
}

/** stale_action is always HTTP 409; transport adapters use the other conventional mappings. */
export const ERROR_HTTP_STATUS = { model_armor_configuration: 500, model_armor_authentication: 500, model_armor_unavailable: 503, model_armor_timeout: 503, model_armor_partial_failure: 503, model_armor_invalid_response: 500, model_armor_input: 400, unauthenticated: 401, forbidden: 403, not_found: 404, invalid_action: 400, stale_action: 409, stale_version: 409, energy_exhausted: 429, rate_limited: 429, expired: 410, conflict: 409, temporarily_unavailable: 503, relay_reconsider: 409, relay_blocked: 422 } as const satisfies Record<ErrorCode, number>;
