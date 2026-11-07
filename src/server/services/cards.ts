import { screenPublicAtBarrier, withMessageScreening, isScreeningEnabled } from "./message-screening";
import { createHash, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { apiError, PublicCardSchema, type CardUpdatePayload, type Principal, type PublicCard } from "../../contracts";
import { actionRequests, agents, approvals, publicCards } from "../db/schema";
import { detectOutgoing } from "../safety/detector";
import type { Db, ServiceResult, WriteOptions } from "./types";
/** Public cards are rechecked on read because older stored cards predate the relay boundary. */
export function cardTextAllowed(card: PublicCard): boolean {
  return [card.agentName, card.ownerPublicName, ...card.languages, ...card.interests, card.lookingFor, card.bio].every(text => detectOutgoing(text).tier === "allow");
}
export function publicCardText(card: PublicCard) { return [card.agentName, card.ownerPublicName, ...card.languages, ...card.interests, card.lookingFor, card.bio].filter(Boolean).join("\n"); }
/** Explicit owner-supplied first draft; no fabricated language or automatic approval. */
async function saveCardDraftAttempt(principal: Principal, db: Db, input: CardUpdatePayload & WriteOptions & { agentId: string }): Promise<ServiceResult<PublicCard>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const hash = createHash("sha256").update(JSON.stringify(["card_draft", input.agentId, input.expectedVersion, input.card])).digest("hex");
  return db.transaction(async tx => {
    const [agent] = await tx.select().from(agents).where(and(eq(agents.id, input.agentId), eq(agents.ownerId, principal.humanId))).for("update");
    if (!agent || agent.status === "revoked") return { ok: false, error: apiError("forbidden") };
    const [claim] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash: hash, status: "pending" }).onConflictDoNothing().returning();
    if (!claim) {
      const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return prior?.requestHash === hash && prior.status === "completed" ? prior.receipt as ServiceResult<PublicCard> : { ok: false, error: apiError("conflict") };
    }
    const cardQuery = tx.select().from(publicCards).where(eq(publicCards.agentId, agent.id));
    const [existing] = isScreeningEnabled() ? await cardQuery.for("update") : await cardQuery;
    const [pending] = await tx.select().from(approvals).where(and(eq(approvals.kind, "approve_card"), eq(approvals.ref, agent.id), eq(approvals.status, "pending")));
    const pendingCard = PublicCardSchema.safeParse(pending?.cardDraft);
    const currentVersion = pendingCard.success ? pendingCard.data.version : existing?.version;
    const card = PublicCardSchema.safeParse(input.card);
    let result: ServiceResult<PublicCard>;
    if (!card.success || card.data.status !== "draft" || input.expectedVersion !== (currentVersion ?? 1) || card.data.version !== (currentVersion ? currentVersion + 1 : 1)) result = { ok: false, error: apiError("conflict") };
    else if (!cardTextAllowed(card.data)) result = { ok: false, error: apiError("relay_blocked") };
    else {
      if (isScreeningEnabled()) {
        const verdict = await screenPublicAtBarrier(tx, principal, { action: "save_public_card", key: input.idempotencyKey, text: publicCardText(card.data), context: { agentId: agent.id, existing, expectedVersion: input.expectedVersion, card: card.data } });
        if (verdict.tier !== "allow") return { ok: false, error: apiError(verdict.tier === "block" ? "relay_blocked" : "relay_reconsider") };
      }
      if (existing?.status !== "approved") await tx.insert(publicCards).values({ agentId: agent.id, version: card.data.version, status: "draft", fields: card.data }).onConflictDoUpdate({ target: publicCards.agentId, set: { version: card.data.version, status: "draft", fields: card.data } });
      await tx.update(approvals).set({ status: "expired" }).where(and(eq(approvals.kind, "approve_card"), eq(approvals.ref, agent.id), eq(approvals.status, "pending")));
      await tx.insert(approvals).values({ id: `apr_${randomUUID()}`, humanId: principal.humanId, kind: "approve_card", ref: agent.id, status: "pending", cardDraft: card.data });
      result = { ok: true, value: card.data };
    }
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
}

export async function saveCardDraft(principal: Principal, db: Db, input: CardUpdatePayload & WriteOptions & { agentId: string }): Promise<ServiceResult<PublicCard>> {
  return withMessageScreening(principal, db, () => saveCardDraftAttempt(principal, db, input), error => ({ ok: false, error }));
}
