import { createHash, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { apiError, OnboardingDraftSchema, type OnboardingDraft, type Principal } from "../../contracts";
import { actionRequests, agents, approvals, ownerDisclosures, publicCards } from "../db/schema";
import { cardTextAllowed, publicCardText } from "./cards";
import { detectOutgoing } from "../safety/detector";
import { screenAtBarrier, withMessageScreening } from "./message-screening";
import type { Db, ServiceResult } from "./types";

export { OnboardingDraftSchema } from "../../contracts";

/** The agent may only submit an unpublished first draft for its own owner. */
export async function submitOnboardingDraft(principal: Principal, db: Db, input: OnboardingDraft): Promise<ServiceResult<{ ok: true }>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  const parsed = OnboardingDraftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: apiError("invalid_action") };
  const hash = createHash("sha256").update(JSON.stringify(parsed.data)).digest("hex");
  const attempt = () => db.transaction(async tx => {
    const [agent] = await tx.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active"))).for("update");
    if (!agent) return { ok: false as const, error: apiError("forbidden") };
    const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, agent.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    if (prior) return prior.requestHash === hash && prior.status === "completed" ? prior.receipt as ServiceResult<{ ok: true }> : { ok: false as const, error: apiError("conflict") };
    const [card] = await tx.select().from(publicCards).where(eq(publicCards.agentId, agent.id));
    const [disclosure] = await tx.select().from(ownerDisclosures).where(eq(ownerDisclosures.agentId, agent.id));
    if (card || disclosure?.proposal || disclosure?.confirmedAt) return { ok: false as const, error: apiError("conflict") };
    if (input.cityProposal && [input.cityProposal.label, input.cityProposal.country].some(value => detectOutgoing(value).tier !== "allow")) return { ok: false as const, error: apiError("relay_blocked") };
    if (!cardTextAllowed(input.card)) return { ok: false as const, error: apiError("relay_blocked") };
    const verdict = await screenAtBarrier(tx, principal, { action: "onboarding_draft", key: input.idempotencyKey, roomId: "onboarding", recipients: [`human:${principal.ownerId}`], text: `${publicCardText(input.card)}\n${Object.values(input.disclosure ?? {}).map(item => item.reason).join("\n")}\n${input.cityProposal?.label ?? ""}`, context: parsed.data });
    if (verdict.tier !== "allow") return { ok: false as const, error: apiError(verdict.tier === "block" ? "relay_blocked" : "relay_reconsider") };
    const [reserved] = await tx.insert(actionRequests).values({ actorKind: "agent", actorId: agent.id, idempotencyKey: input.idempotencyKey, requestHash: hash, status: "pending" }).onConflictDoNothing().returning();
    if (!reserved) return { ok: false as const, error: apiError("conflict") };
    await tx.insert(publicCards).values({ agentId: agent.id, version: 1, status: "draft", fields: input.card });
    await tx.insert(approvals).values({ id: `apr_${randomUUID()}`, humanId: principal.ownerId, kind: "approve_card", ref: agent.id, status: "pending", cardDraft: input.card });
    await tx.insert(ownerDisclosures).values({ agentId: agent.id, proposal: input.disclosure, cityProposal: input.cityProposal ?? null, lastProposedAt: new Date() }).onConflictDoUpdate({ target: ownerDisclosures.agentId, set: { proposal: input.disclosure, cityProposal: input.cityProposal ?? null, lastProposedAt: new Date() } });
    const result = { ok: true as const, value: { ok: true as const } };
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, agent.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
  return withMessageScreening(principal, db, attempt, error => ({ ok: false, error }));
}
