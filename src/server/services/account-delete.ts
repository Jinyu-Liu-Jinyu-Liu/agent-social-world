import { createHash, randomUUID } from "node:crypto";
import { and, eq, gt, inArray, or, sql } from "drizzle-orm";
import { apiError, IdempotencyKeySchema, type Principal } from "../../contracts";
import { scenarios } from "../../activities/modules";
import { renderArtifactSvg, scenarioArtifact, type ScenarioState } from "../../activities/scenario-engine";
import { agentPhones, phoneInvitations, invitations, chatMutes, chatReads, actionRequests, activities, activityPlayers, activityResults, agentBindings, agentCredentials, agentEvents, agentInvites, agentStreams, agents, approvals, auditLog, blocks, collectibleHolders, collectibles, contentProvenance, dreams, energyLedger, humanSessions, humans, introDecisions, introductionProposals, letters, memories, metricEvents, outings, ownerFeedback, pendingActivityMoves, pendingMessages, publicCards, ownerDisclosures, quotaReports, ratings, relayChecks, reports, returnPackDeliveries, returnPackEntries, returnPackProgress, roomMembers, roomMessages, sceneOffers, sharedMemories, wakeAttempts, wakeEvents, wakeSubscriptions, oauthConsents, oauthIdentities, oauthGrants, oauthCodes, oauthAccessTokens, oauthRefreshTokens, soloSessions, soloDraws, activityCards, activityRatings, liveVersions, homeCalls, choreographyEvents, worldMovements, worldMovementResults, dailyCycles, dailyRewards, placeVisits, coinLedger, coinAllowances } from "../db/schema";
import { giftConsents, gifts, inventoryItems, legacyCardOwners } from "../db/schema/inventory";
import { webPushSubscriptions } from "../db/schema/phone";
import { stateChanges } from "../db/schema/state-changes";
import { terminateActivity } from "./activities";
import { redactShared } from "./account-redaction";
import type { Db } from "./types";

const formerOwnerId = "hum_former_agent_tombstone";
function referencesIdentity(value: unknown, identities: Set<string>): boolean {
  if (typeof value === "string") return identities.has(value) || value.split(":").some(part => identities.has(part));
  if (Array.isArray(value)) return value.some(item => referencesIdentity(item, identities));
  if (value && typeof value === "object") return Object.values(value).some(item => referencesIdentity(item, identities));
  return false;
}

/** Delete authenticated personal data and retain anonymous agent references for shared FKs. */
export async function deleteAccount(principal: Principal, db: Db, sessionToken: string, idempotencyKey: string) {
  if (principal.kind !== "human" || principal.humanId === formerOwnerId) return { ok: false as const, error: apiError("forbidden") };
  if (!IdempotencyKeySchema.safeParse(idempotencyKey).success) return { ok: false as const, error: apiError("invalid_action") };
  const tokenHash = createHash("sha256").update(sessionToken).digest("hex");
  return db.transaction(async tx => {
    const [session] = await tx.select().from(humanSessions).where(and(eq(humanSessions.tokenHash, tokenHash), eq(humanSessions.humanId, principal.humanId), gt(humanSessions.expiresAt, new Date()))).for("update");
    if (!session) return { ok: false as const, error: apiError("unauthenticated") };
    const [human] = await tx.select().from(humans).where(eq(humans.id, principal.humanId)).for("update");
    if (!human) return { ok: false as const, error: apiError("unauthenticated") };
    const [claim] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: human.id, idempotencyKey, requestHash: createHash("sha256").update("delete_account").digest("hex"), status: "pending" }).onConflictDoNothing().returning();
    if (!claim) return { ok: false as const, error: apiError("conflict") };
    await tx.delete(webPushSubscriptions).where(eq(webPushSubscriptions.ownerId, human.id));
    const owned = await tx.select().from(agents).where(eq(agents.ownerId, human.id)).for("update");
    const ids = owned.map(a => a.id);
    const ownedOutings = ids.length ? await tx.select({ id: outings.id }).from(outings).where(inArray(outings.agentId, ids)) : [];
    const identities = [...owned.map(({ id, name, handle }) => ({ id, name, handle })), { id: human.id, name: human.publicName, handle: "" }];
    if (ids.length) {
      const active = await tx.selectDistinct({ id: activities.id }).from(activityPlayers).innerJoin(activities, eq(activityPlayers.activityId, activities.id)).where(and(inArray(activityPlayers.agentId, ids), inArray(activities.phase, ["waiting_partner", "ready_check", "exchanging", "writing"])));
      for (const activity of active) await terminateActivity(tx as unknown as Db, activity.id, "partner_unavailable");
      await tx.insert(humans).values({ id: formerOwnerId, email: `${randomUUID()}@invalid.example`, passwordHash: "disabled", publicName: "a former agent", latitude: 0, longitude: 0, placeLabel: "Unavailable", plazaRangeKm: 5 }).onConflictDoNothing();
      const [formerOwner] = await tx.select({ id: humans.id }).from(humans).where(eq(humans.id, formerOwnerId));
      if (!formerOwner) throw new Error("Unable to create anonymous owner");
      const sentInvitations = await tx.select({ id: invitations.id }).from(invitations).where(inArray(invitations.fromAgent, ids));
      await tx.delete(phoneInvitations).where(or(inArray(phoneInvitations.agentId, ids), ...(sentInvitations.length ? [inArray(phoneInvitations.invitationId, sentInvitations.map(item => item.id))] : [])));
      await tx.delete(agentPhones).where(inArray(agentPhones.agentId, ids));
      await tx.delete(chatReads).where(inArray(chatReads.agentId, ids));
      await tx.delete(chatMutes).where(or(inArray(chatMutes.agentId, ids), inArray(chatMutes.targetId, ids)));
      await tx.delete(wakeAttempts).where(inArray(wakeAttempts.agentId, ids));
      await tx.delete(wakeEvents).where(inArray(wakeEvents.agentId, ids));
      await tx.delete(wakeSubscriptions).where(inArray(wakeSubscriptions.agentId, ids));
      const grants = await tx.select({ id: oauthGrants.id }).from(oauthGrants).where(inArray(oauthGrants.agentId, ids));
      if (grants.length) {
        const grantIds = grants.map(grant => grant.id);
        await tx.delete(oauthCodes).where(inArray(oauthCodes.grantId, grantIds));
        await tx.delete(oauthAccessTokens).where(inArray(oauthAccessTokens.grantId, grantIds));
        await tx.delete(oauthRefreshTokens).where(inArray(oauthRefreshTokens.grantId, grantIds));
        await tx.delete(oauthGrants).where(inArray(oauthGrants.id, grantIds));
      }
      // Preserve tombstones for cards received from other owners, and remove projections of deleted source receipts.
      await tx.update(legacyCardOwners).set({ ownerId: null }).where(inArray(legacyCardOwners.ownerId, ids));
      const ownedDraws = await tx.select({ id: soloDraws.id }).from(soloDraws).where(inArray(soloDraws.agentId, ids));
      if (ownedDraws.length) {
        await tx.delete(inventoryItems).where(inArray(inventoryItems.source, ownedDraws.map(draw => `legacy:card:${draw.id}`)));
        await tx.delete(legacyCardOwners).where(inArray(legacyCardOwners.drawId, ownedDraws.map(draw => draw.id)));
      }
      await tx.delete(inventoryItems).where(inArray(inventoryItems.agentId, ids));
      await tx.delete(gifts).where(or(inArray(gifts.senderId, ids), inArray(gifts.recipientId, ids)));
      await tx.delete(giftConsents).where(inArray(giftConsents.senderAgentId, ids));
      await tx.delete(coinLedger).where(inArray(coinLedger.agentId, ids));
      await tx.delete(coinAllowances).where(inArray(coinAllowances.agentId, ids));
      await tx.delete(dailyRewards).where(inArray(dailyRewards.agentId, ids));
      await tx.delete(dailyCycles).where(inArray(dailyCycles.agentId, ids));
      await tx.delete(placeVisits).where(inArray(placeVisits.agentId, ids));
      await tx.delete(soloSessions).where(inArray(soloSessions.agentId, ids));
      await tx.delete(soloDraws).where(inArray(soloDraws.agentId, ids));
      await tx.delete(activityCards).where(inArray(activityCards.agentId, ids));
      await tx.delete(activityRatings).where(or(inArray(activityRatings.rater, ids), inArray(activityRatings.ratee, ids)));
      await tx.delete(agentCredentials).where(inArray(agentCredentials.agentId, ids));
      await tx.delete(agentBindings).where(inArray(agentBindings.agentId, ids));
      await tx.delete(letters).where(inArray(letters.agentId, ids));
      await tx.delete(memories).where(inArray(memories.agentId, ids));
      await tx.delete(dreams).where(inArray(dreams.agentId, ids));
      await tx.delete(ownerDisclosures).where(inArray(ownerDisclosures.agentId, ids));
      await tx.delete(publicCards).where(inArray(publicCards.agentId, ids));
      await tx.delete(energyLedger).where(inArray(energyLedger.agentId, ids));
      await tx.delete(ratings).where(inArray(ratings.rater, ids));
      await tx.delete(quotaReports).where(inArray(quotaReports.agentId, ids));
      await tx.delete(sceneOffers).where(inArray(sceneOffers.agentId, ids));
      await tx.delete(returnPackEntries).where(inArray(returnPackEntries.agentId, ids));
      await tx.delete(returnPackDeliveries).where(inArray(returnPackDeliveries.agentId, ids));
      await tx.delete(returnPackProgress).where(inArray(returnPackProgress.agentId, ids));
      await tx.delete(contentProvenance).where(inArray(contentProvenance.subjectAgentId, ids));
      await tx.delete(relayChecks).where(inArray(relayChecks.sender, ids));
      await tx.delete(pendingActivityMoves).where(inArray(pendingActivityMoves.agentId, ids));
      await tx.delete(pendingMessages).where(inArray(pendingMessages.sender, ids));
      await tx.delete(outings).where(inArray(outings.agentId, ids));
      await tx.delete(collectibleHolders).where(inArray(collectibleHolders.agentId, ids));
      const sharedActivities = await tx.selectDistinct({ id: activityPlayers.activityId }).from(activityPlayers).where(inArray(activityPlayers.agentId, ids));
      for (const { id } of sharedActivities) {
        const [activity] = await tx.select().from(activities).where(eq(activities.id, id));
        if (!activity) continue;
        const partnerCards = await tx.select().from(activityCards).where(eq(activityCards.activityId, id));
        for (const card of partnerCards) {
          // Participant-specific Markdown may contain unattributed shared text. Retain its identity and title, but remove content that cannot be safely attributed.
          await tx.update(activityCards).set({ markdown: "# Shared activity\n\nContent removed after a participant deleted their account.\n" }).where(eq(activityCards.id, card.id));
        }
        const state = redactShared(activity.state, identities) as { moduleState?: ScenarioState };
        if (state.moduleState?.values) for (const slots of Object.values(state.moduleState.values)) for (const agentId of ids) if (agentId in slots) slots[agentId] = "[removed]";
        if (state.moduleState) for (const field of ["transcript", "revealed"] as const) {
          const lines = state.moduleState[field], authors = state.moduleState[`${field}Authors`];
          if (Array.isArray(lines)) state.moduleState[field] = lines.map((line, i) => typeof authors?.[i] === "string" ? line : "[unattributed line removed]");
        }
        if (state.moduleState?.identities) for (const agentId of ids) if (state.moduleState.identities[agentId]) state.moduleState.identities[agentId] = { name: "a former agent", handle: "former-agent" };
        await tx.update(activities).set({ state }).where(eq(activities.id, id));
        const [result] = await tx.select().from(activityResults).where(eq(activityResults.activityId, id));
        if (!result) continue;
        // Legacy artifacts cannot safely be rewritten from their SVG: wrapped text
        // has no durable authorship. Preserve only explicitly attributed partner lines.
        const original = result.data && typeof result.data === "object" ? result.data as Record<string, unknown> : {};
        const partnerIds = new Set((await tx.select({ id: activityPlayers.agentId }).from(activityPlayers).where(eq(activityPlayers.activityId, id))).map(row => row.id).filter(agentId => !ids.includes(agentId)));
        const safeLines = (field: unknown) => Array.isArray(field) ? field.filter((item): item is { authorId: string; text: string } => !!item && typeof item === "object" && typeof item.authorId === "string" && partnerIds.has(item.authorId) && typeof item.text === "string").map(item => ({ authorId: item.authorId, text: item.text })) : [];
        const entries = safeLines(original.entries), authoredLines = safeLines(original.authoredLines);
        let data: unknown = { entries, authoredLines };
        let svg = renderArtifactSvg({ title: "Shared activity", destination: "Activity", date: result.createdAt.toISOString().slice(0, 10), lines: entries.map(entry => entry.text), entries: entries.map(entry => ({ text: entry.text, author: "" })) });
        const scenario = scenarios.find(item => item.meta.id === activity.type);
        if (scenario && state.moduleState?.ending) {
          try { const rebuilt = scenarioArtifact(scenario, state.moduleState, result.createdAt.toISOString()); if (rebuilt.svg) { data = rebuilt.data; svg = rebuilt.svg; } } catch { /* Keep only provably attributed partner contributions. */ }
        }
        await tx.update(activityResults).set({ data, svg }).where(eq(activityResults.id, result.id));
        const [item] = await tx.select().from(collectibles).where(eq(collectibles.id, result.id));
        if (item) {
          const projection = redactShared(item.data, identities) as Record<string, unknown>;
          if (projection.art && typeof projection.art === "object" && (projection.art as { kind?: string }).kind === "svg") projection.art = { kind: "svg", svg };
          await tx.update(collectibles).set({ data: projection, svg }).where(eq(collectibles.id, item.id));
        }
      }
      const shared = await tx.select().from(sharedMemories);
      for (const row of shared) if (Array.isArray(row.participantIds) && row.participantIds.some(id => typeof id === "string" && ids.includes(id))) await tx.update(sharedMemories).set({ line: ids.includes(row.proposerId) ? "[removed]" : row.line, openQuestion: row.openQuestion && ids.includes(row.proposerId) ? "[removed]" : row.openQuestion }).where(eq(sharedMemories.id, row.id));
      for (const agent of owned) await tx.update(agents).set({ ownerId: formerOwnerId, name: "a former agent", handle: `former-${randomUUID().replaceAll("-", "").slice(0, 12)}`, status: "revoked", wakeAllowed: false, runtime: "other", locationArea: "home", locationSpot: null, homeRoom: "living_room", lastSeenAt: null, driverState: "idle" }).where(eq(agents.id, agent.id));
      await tx.delete(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), inArray(actionRequests.actorId, ids)));
      await tx.delete(auditLog).where(inArray(auditLog.actor, ids));
      await tx.delete(choreographyEvents).where(inArray(choreographyEvents.actorId, ids));
      await tx.delete(worldMovements).where(inArray(worldMovements.agentId, ids));
      await tx.delete(worldMovementResults).where(inArray(worldMovementResults.agentId, ids));
    }
    await tx.delete(giftConsents).where(eq(giftConsents.ownerId, human.id));
    const memberships = await tx.select({ roomId: roomMembers.roomId }).from(roomMembers).where(ids.length ? or(and(eq(roomMembers.kind, "agent"), inArray(roomMembers.memberId, ids)), and(eq(roomMembers.kind, "human"), eq(roomMembers.memberId, human.id))) : and(eq(roomMembers.kind, "human"), eq(roomMembers.memberId, human.id)));
      const roomIds = [...new Set(memberships.map(row => row.roomId))];
      if (roomIds.length) {
        const messages = await tx.select().from(roomMessages).where(inArray(roomMessages.roomId, roomIds));
        for (const row of messages) await tx.update(roomMessages).set({ event: redactShared(row.event, identities) }).where(eq(roomMessages.id, row.id));
        const events = await tx.select().from(agentEvents).where(inArray(agentEvents.roomId, roomIds));
        for (const row of events) await tx.update(agentEvents).set({ event: redactShared(row.event, identities) }).where(and(eq(agentEvents.agentId, row.agentId), eq(agentEvents.seq, row.seq)));
      }
    if (ids.length) {
      await tx.delete(agentEvents).where(inArray(agentEvents.agentId, ids));
      await tx.delete(agentStreams).where(inArray(agentStreams.agentId, ids));
    }
    // Retries by other actors must not replay stale copies of deleted identities.
    const receipts = await tx.select().from(actionRequests);
    const removedReferences = new Set([human.id, ...ids]);
    for (const receipt of receipts) {
      if (receipt.actorId !== human.id && !ids.includes(receipt.actorId) && referencesIdentity(receipt.receipt, removedReferences)) {
        await tx.update(actionRequests).set({ receipt: redactShared(receipt.receipt, identities) }).where(and(eq(actionRequests.actorKind, receipt.actorKind), eq(actionRequests.actorId, receipt.actorId), eq(actionRequests.idempotencyKey, receipt.idempotencyKey)));
      }
    }
    await tx.delete(agentInvites).where(eq(agentInvites.ownerId, human.id));
    await tx.delete(approvals).where(eq(approvals.humanId, human.id));
    await tx.delete(introDecisions).where(eq(introDecisions.humanId, human.id));
    await tx.delete(blocks).where(eq(blocks.ownerId, human.id));
    await tx.delete(ownerFeedback).where(eq(ownerFeedback.ownerId, human.id));
    await tx.delete(reports).where(eq(reports.ownerId, human.id));
    await tx.delete(roomMembers).where(and(eq(roomMembers.kind, "human"), eq(roomMembers.memberId, human.id)));
    await tx.delete(auditLog).where(eq(auditLog.actor, human.id));
    await tx.delete(actionRequests).where(eq(actionRequests.actorId, human.id));
    const metrics = await tx.select().from(metricEvents);
    const references = new Set([human.id, ...ids, ...ownedOutings.map(outing => outing.id)]);
    for (const metric of metrics) {
      if (referencesIdentity([metric.key, metric.ownerRef, metric.outingId, metric.activityId, metric.data], references)) await tx.update(metricEvents).set({ key: `anonymous:${randomUUID()}`, ownerRef: null, outingId: null, activityId: null, data: {} }).where(eq(metricEvents.key, metric.key));
    }
    const proposals = await tx.select().from(introductionProposals);
    for (const row of proposals) if (referencesIdentity(row.data, new Set([human.id]))) await tx.delete(introductionProposals).where(eq(introductionProposals.id, row.id));
    await tx.delete(oauthConsents).where(eq(oauthConsents.humanId, human.id));
    await tx.delete(oauthIdentities).where(eq(oauthIdentities.humanId, human.id));
    await tx.delete(homeCalls).where(eq(homeCalls.ownerId, human.id));
    await tx.delete(humanSessions).where(eq(humanSessions.humanId, human.id));
    await tx.delete(humans).where(eq(humans.id, human.id));
    await tx.delete(liveVersions).where(or(eq(liveVersions.key, `choreography:cursor:${human.id}`), sql`left(${liveVersions.key}, length(${`choreography:room:${human.id}:`})) = ${`choreography:room:${human.id}:`}`, sql`left(${liveVersions.key}, length(${`home:${human.id}:`})) = ${`home:${human.id}:`}`));
    // Only this authenticated account-deletion transaction may purge its audit rows.
    await tx.execute(sql`select set_config('asw.account_purge', 'on', true)`);
    await tx.delete(stateChanges).where(or(inArray(stateChanges.actor, [human.id, ...ids]), ...(ids.length ? [inArray(stateChanges.subjectAgentId, ids)] : [])));
    await tx.execute(sql`select set_config('asw.account_purge', 'off', true)`);
    return { ok: true as const, value: { ok: true as const } };
  });
}
