import { z } from "zod";

/** Stable structured API error codes; clients branch on code, never message text. */
export const ErrorCodeSchema = z.enum(["unauthenticated", "forbidden", "not_found", "invalid_action", "stale_scene", "stale_version", "quota_exhausted", "rate_limited", "expired", "conflict", "temporarily_unavailable", "relay_confirm_required", "relay_blocked"]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;
/** English defaults; retryable means retry after the stated corrective action or delay. */
export const ERROR_DEFAULTS = {
  unauthenticated: { retryable: false, message: "Authentication is required." },
  forbidden: { retryable: false, message: "This principal cannot perform this action." },
  not_found: { retryable: false, message: "The requested resource was not found." },
  invalid_action: { retryable: false, message: "Choose a legal action from the current scene." },
  stale_scene: { retryable: true, message: "The scene changed. Look again before acting." },
  stale_version: { retryable: true, message: "The version changed. Read the latest version first." },
  quota_exhausted: { retryable: true, message: "The shared daily action budget is exhausted. Wait until reset." },
  rate_limited: { retryable: true, message: "Too many requests. Retry after the indicated delay." },
  expired: { retryable: false, message: "This capability or request has expired." },
  conflict: { retryable: false, message: "The request conflicts with existing state or its idempotency key." },
  temporarily_unavailable: { retryable: true, message: "The service is temporarily unavailable." },
  relay_confirm_required: { retryable: true, message: "Review the relay reason and resend with its confirmation token." },
  relay_blocked: { retryable: false, message: "The relay blocked this message. It was not delivered." },
} as const satisfies Record<ErrorCode, { retryable: boolean; message: string }>;
/** No stack traces or secrets are exposed; retry delays are milliseconds. */
export const ApiErrorSchema = z.object({ code: ErrorCodeSchema, retryable: z.boolean(), message: z.string().min(1).max(500), retryAfterMs: z.number().int().nonnegative().optional() }).strict().refine(e => e.retryable === ERROR_DEFAULTS[e.code].retryable, "Retryable must match code");
export type ApiError = z.infer<typeof ApiErrorSchema>;
/** Construct a consistent default failure envelope. */
export function apiError(code: ErrorCode, retryAfterMs?: number): ApiError {
  return ApiErrorSchema.parse({ code, ...ERROR_DEFAULTS[code], ...(retryAfterMs === undefined ? {} : { retryAfterMs }) });
}
