import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { apiError, DisclosureProposalSchema, OnboardingApprovalSchema, PublicCardSchema, type OnboardingApproval, type Principal } from "../../contracts";
import { actionRequests, agents, approvals, humans, ownerDisclosures, publicCards } from "../db/schema";
import { cardTextAllowed, publicCardText } from "./cards";
import { containsUndisclosed, projectPublicCard } from "./owner-disclosure";
import { safeDisplayName } from "./display-name";
import { detectOutgoing } from "../safety/detector";
import { nextLocalMidnight } from "./budget";
import { screenPublicAtBarrier, withMessageScreening } from "./message-screening";
import type { Db, ServiceResult } from "./types";

export { OnboardingApprovalSchema } from "../../contracts";
export async function approveOnboarding(principal: Principal, db: Db, agentId: string, input: OnboardingApproval): Promise<ServiceResult<{ ok: true }>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const parsed = OnboardingApprovalSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: apiError("invalid_action") };
  const hash = createHash("sha256").update(JSON.stringify([agentId, parsed.data])).digest("hex");
  const attempt = () => db.transaction(async tx => {
    const [human] = await tx.select().from(humans).where(eq(humans.id, principal.humanId)).for("update");
    if (!human) return { ok: false as const, error: apiError("forbidden") };
    const [agent] = await tx.select().from(agents).where(and(eq(agents.id, agentId), eq(agents.ownerId, principal.humanId), eq(agents.status, "active"))).for("update");
    if (!agent) return { ok: false as const, error: apiError("forbidden") };
    const [prior] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    if (prior) return prior.requestHash === hash && prior.status === "completed" ? prior.receipt as ServiceResult<{ ok: true }> : { ok: false as const, error: apiError("conflict") };
    const [approval] = await tx.select().from(approvals).where(and(eq(approvals.id, input.approvalId), eq(approvals.humanId, principal.humanId), eq(approvals.ref, agent.id), eq(approvals.kind, "approve_card"), eq(approvals.status, "pending"))).for("update");
    const [row] = await tx.select().from(publicCards).where(eq(publicCards.agentId, agent.id)).for("update");
    const [disclosure] = await tx.select().from(ownerDisclosures).where(eq(ownerDisclosures.agentId, agent.id)).for("update");
    const card = PublicCardSchema.safeParse(approval?.cardDraft);
    if (!approval || !row || row.status !== "draft" || !card.success || card.data.status !== "draft" || card.data.version !== input.cardVersion || row.version !== input.cardVersion || (disclosure?.version ?? 0) !== input.disclosureVersion || disclosure?.confirmedAt) return { ok: false as const, error: apiError("stale_version") };
    if (!human.locationSet && !input.city) return { ok: false as const, error: { ...apiError("invalid_action"), message: "Choose and approve your city before entering the game." } };
    if (human.locationSet && input.city) return { ok: false as const, error: apiError("stale_version") };
    if (input.city && [input.city.label, input.city.country].some(value => detectOutgoing(value).tier !== "allow")) return { ok: false as const, error: apiError("relay_blocked") };
    const selected = input.card ?? card.data;
    if (selected.status !== "draft" || selected.version !== card.data.version) return { ok: false as const, error: apiError("invalid_action") };
    // These dynamic values must come from the exact card the human is reviewing.
    const sources: Record<string, string[]> = { nickname: [selected.ownerPublicName], languages: selected.languages };
    for (const [id, values] of Object.entries(sources)) if (input.fields[id]?.value.some(value => !values.includes(value))) return { ok: false as const, error: apiError("invalid_action") };
    // City remains owner-only here: onboarding drafts cannot provide it.
    if (input.fields.city?.value.length) return { ok: false as const, error: apiError("invalid_action") };
    const projected = projectPublicCard(selected, input.fields);
    // A removed suggestion must not leak through free-form text on the card.
    const proposal = DisclosureProposalSchema.safeParse(disclosure?.proposal);
    if (proposal.success) {
      const withheld = Object.fromEntries(Object.entries(proposal.data).flatMap(([id, suggestion]) => {
        const kept = input.fields[id]?.value ?? [];
        const removed = suggestion.value.filter(value => !kept.includes(value));
        return removed.length ? [[id, { value: removed, level: "matching" as const, preferNotToSay: false }]] : [];
      }));
      if (containsUndisclosed(withheld, publicCardText(projected), "card")) return { ok: false as const, error: apiError("relay_reconsider") };
    }
    if (!cardTextAllowed(projected)) return { ok: false as const, error: apiError("relay_blocked") };
    const verdict = await screenPublicAtBarrier(tx, principal, { action: "approve_onboarding", key: input.idempotencyKey, text: publicCardText(projected), context: { approval, row, disclosure, fields: input.fields } });
    if (verdict.tier !== "allow") return { ok: false as const, error: apiError(verdict.tier === "block" ? "relay_blocked" : "relay_reconsider") };
    const [reserved] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash: hash, status: "pending" }).onConflictDoNothing().returning();
    if (!reserved) return { ok: false as const, error: apiError("conflict") };
    const now = new Date();
    await tx.update(publicCards).set({ status: "approved", fields: { ...selected, status: "approved", approvedAt: now.toISOString() } }).where(eq(publicCards.agentId, agent.id));
    if (!human.locationSet && input.city) {
      // Publish only the consent-projected name, which passed the screening barrier.
      await tx.update(humans).set({ publicName: projected.ownerPublicName, latitude: input.city.lat, longitude: input.city.lng, placeLabel: input.city.label, timezone: input.city.timezone, locationSet: true }).where(eq(humans.id, human.id));
      await tx.update(agents).set({ resetsAt: nextLocalMidnight(now, input.city.timezone) }).where(eq(agents.ownerId, human.id));
    }
    await tx.update(agents).set({ name: safeDisplayName(selected.agentName, "Agent") }).where(eq(agents.id, agent.id));
    await tx.update(approvals).set({ status: "accepted" }).where(eq(approvals.id, approval.id));
    await tx.insert(ownerDisclosures).values({ agentId: agent.id, version: 1, fields: input.fields, confirmedAt: now }).onConflictDoUpdate({ target: ownerDisclosures.agentId, set: { version: input.disclosureVersion + 1, fields: input.fields, proposal: null, cityProposal: null, confirmedAt: now } });
    const result = { ok: true as const, value: { ok: true as const } };
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return result;
  });
  return withMessageScreening(principal, db, attempt, error => ({ ok: false, error }));
}
