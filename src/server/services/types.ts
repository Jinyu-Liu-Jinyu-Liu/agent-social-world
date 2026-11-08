import type { Principal, ApiError, IdempotencyKey, Human, AgentCredentials, PublicCard, Letter, Memory, Collectible, Dream, AgentIntroduction, EventEnvelope } from "../../contracts";

/** Existing Drizzle handle inferred from db/client without opening a connection. */
export type Db = ReturnType<typeof import("../db/client").getConnection>["db"];
/** No domain implementation is provided in the contract orders; HTTP adapters must map this to failure. */
export class NotImplementedError extends Error {
  readonly code = "temporarily_unavailable";
  readonly retryable = true;
  constructor(readonly operation: string) { super(`${operation} is not implemented`); this.name = "NotImplementedError"; }
}
/** Domain services return structured failures, never fabricated success. */
export type ServiceResult<T> = { ok: true; value: T } | { ok: false; error: ApiError };
/** Bootstrap operations have no trusted identity yet; all others require Principal. */
export type BootstrapPrincipal = Principal | null;
/** All writes, including sign-in and token rotation, carry a principal-scoped key. */
export interface WriteOptions { idempotencyKey: IdempotencyKey }
/** Raw session token is returned once and stored only as a hash. */
export interface HumanSession { human: Human; sessionToken: string; expiresAt: string }
/** Service read union for read?ref; owner/member access must be checked. */
export type ReadResult = { kind: "letter"; value: Letter } | { kind: "memory"; value: Memory } | { kind: "collectible"; value: Collectible } | { kind: "dream"; value: Dream } | { kind: "intro"; value: AgentIntroduction } | { kind: "activity_state"; value: import("../../contracts").ActivityStatePage } | { kind: "card"; value: PublicCard; untrusted: true } | { kind: "room"; value: { events: (EventEnvelope & { untrusted: boolean })[]; beforeEventId?: string; hasMore: boolean } };
/** Claim receipts contain no plaintext credential; bearer keys originate on the client. */
export type ClaimResult = AgentCredentials;
/** Shared stub sink consumes arguments without invoking DB or exposing secrets. */
export function notImplemented(operation: string, ...inputs: readonly unknown[]): never {
  void inputs;
  throw new NotImplementedError(operation);
}
