import type { Principal, ApiError, IdempotencyKey, Human, Agent, AgentCredentials, PublicCard, Letter, Memory, Collectible, Dream, IntroProposal, EventView, Cursor } from "../../contracts";

/** Existing Drizzle handle inferred from db/client without opening a connection. */
export type Db = ReturnType<typeof import("../db/client").getConnection>["db"];
/** No domain implementation is provided in W0b; HTTP adapters must map this to failure. */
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
export type ReadResult = { kind: "letter"; value: Letter } | { kind: "memory"; value: Memory } | { kind: "collectible"; value: Collectible } | { kind: "dream"; value: Dream } | { kind: "intro"; value: IntroProposal } | { kind: "card"; value: PublicCard } | { kind: "room"; value: { events: EventView[]; cursor: Cursor; hasMore: boolean } };
/** Secret-bearing claim result is intentionally limited to the once-only credentials. */
export type ClaimResult = AgentCredentials;
/** Agent slot metadata chosen by human; runtime is declared later by the joining agent. */
export type AgentSlotInput = Pick<Agent, "name" | "species">;
/** Shared stub sink consumes arguments without invoking DB or exposing secrets. */
export function notImplemented(operation: string, ...inputs: readonly unknown[]): never {
  void inputs;
  throw new NotImplementedError(operation);
}
