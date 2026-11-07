import { apiError, type Principal, type HumanHome, type ApprovalDecision, type OwnerApprovalItem, type EventEnvelope, type ReturnPack } from "../../contracts";
import { notImplemented, type Db, type ServiceResult, type WriteOptions } from "./types";

/** Human-only: private Home projection scoped to the authenticated owner. */
export async function getHumanHome(principal: Principal, db: Db): Promise<ServiceResult<HumanHome>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  return notImplemented("home.getHumanHome", principal, db);
}

/** Human-only: check ownership, expiry, card version or introduction snapshot before consent. */
export async function decideApproval(principal: Principal, db: Db, input: { approvalId: string; decision: ApprovalDecision } & WriteOptions): Promise<ServiceResult<OwnerApprovalItem>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  return notImplemented("home.decideApproval", principal, db, input);
}

/** Human-only: verify three/four-party room membership; author and mark text untrusted. */
export async function sendHumanMessage(principal: Principal, db: Db, input: { roomId: string; text: string } & WriteOptions): Promise<ServiceResult<EventEnvelope>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  return notImplemented("home.sendHumanMessage", principal, db, input);
}

/** Agent-only: return source-grounded stories for its human; never synthesize evidence. */
export async function returnPack(principal: Principal, db: Db): Promise<ServiceResult<ReturnPack>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  return notImplemented("home.returnPack", principal, db);
}

