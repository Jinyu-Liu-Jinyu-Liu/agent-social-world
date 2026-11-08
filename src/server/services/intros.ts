import { containsMeetingContact } from "./meeting-contact";
import { disclosureGuard } from "./owner-disclosure";
import { containsPrivateText } from "./disclosure";
import { meetingShare } from "./meeting-share";
import { ACTION_ENERGY_COSTS } from "../../contracts";
import { screenAtBarrier } from "./message-screening";
import { safeDisplayName } from "./display-name";
import { randomUUID } from "node:crypto";
import { and, eq, or } from "drizzle-orm";
import { EventEnvelopeSchema, IntroProposalSchema, PublicCardSchema, SpeciesSchema, snapshotHash, apiError, type LegalAction, type ActionResult } from "../../contracts";
import { activities, activityPlayers, agentEvents, agents, approvals, energyLedger, publicCards } from "../db/schema";
import { friendshipStars, introductionProposals } from "../db/schema/home-extra";
import { detectOutgoing } from "../safety/detector";
import { agentBudgetTokens, energyView } from "./energy";
import { canVisit } from "./visits";
import { isBlocked } from "./safety";
import type { Db } from "./types";
import { friendships } from "./friendship";
import { FRIENDSHIP_UNLOCKS } from "./friendship-thresholds";
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
type Agent = typeof agents.$inferSelect;
export async function canIntroduce(db: Executor, agentIds: [string, string], owners: [string, string], sponsorId = agentIds[0]): Promise<boolean> {
  const [sponsor] = await db.select().from(agents).where(and(eq(agents.id, sponsorId), eq(agents.ownerId, owners[0]), eq(agents.status, "active")));
  if (!sponsor || await isBlocked(db, agentIds[0], agentIds[1]) || !await canVisit(db, sponsor.id, agentIds[1])) return false;
  const relation = (await friendships(db)).find(r => r.agentIds.includes(sponsor.id) && r.agentIds.includes(agentIds[1]));
  if ((relation?.stars ?? 0) < FRIENDSHIP_UNLOCKS.introduction) return false;
  for (let index = 0; index < 2; index++) {
    const [agent] = await db.select().from(agents).where(and(eq(agents.id, agentIds[index]), eq(agents.ownerId, owners[index]), eq(agents.status, "active")));
    const [card] = await db.select().from(publicCards).where(and(eq(publicCards.agentId, agentIds[index]), eq(publicCards.status, "approved")));
    if (!agent || !card || !PublicCardSchema.safeParse(card.fields).success) return false;
  }
  return true;
}
export async function introOffers(db: Executor, row: Agent): Promise<Omit<LegalAction, "n">[]> {
  if (row.energyCurrent < 1) return [];
  const [ownCard] = await db.select().from(publicCards).where(and(eq(publicCards.agentId, row.id), eq(publicCards.status, "approved")));
  if (!ownCard || !PublicCardSchema.safeParse(ownCard.fields).success || detectOutgoing(JSON.stringify(ownCard.fields)).tier !== "allow") return [];
  const relations = await friendships(db);
  const targets = relations.filter(relation => relation.stars >= FRIENDSHIP_UNLOCKS.introduction && relation.agentIds.includes(row.id)).map(relation => relation.agentIds.find(id => id !== row.id)!);
  const result: Omit<LegalAction, "n">[] = [];
  for (const targetId of targets) {
    const relation = relations.find(r => r.agentIds.includes(row.id) && r.agentIds.includes(targetId));
    if ((relation?.stars ?? 0) < FRIENDSHIP_UNLOCKS.introduction || !await canVisit(db, row.id, targetId)) continue;
    const [target] = await db.select().from(agents).where(and(eq(agents.id, targetId), eq(agents.status, "active")));
    const [card] = await db.select().from(publicCards).where(and(eq(publicCards.agentId, targetId), eq(publicCards.status, "approved")));
    if (target && target.ownerId !== row.ownerId && card && PublicCardSchema.safeParse(card.fields).success && detectOutgoing(JSON.stringify(card.fields)).tier === "allow") {
      result.push({ id: `propose_intro:${target.handle}`, type: "propose_intro", targetHandle: target.handle, label: `Propose an introduction with ${safeDisplayName(target.name, target.handle)}`, needsText: true, maxTextLength: 1000, energyCost: ACTION_ENERGY_COSTS.propose_intro, funding: "current" } as Omit<LegalAction, "n">);
      const housemates = await db.select({ agent: agents, card: publicCards }).from(agents).innerJoin(publicCards, eq(publicCards.agentId, agents.id)).where(and(eq(agents.ownerId, row.ownerId), eq(agents.status, "active"), eq(publicCards.status, "approved")));
      for (const housemate of housemates) {
        if (housemate.agent.id === row.id || !PublicCardSchema.safeParse(housemate.card.fields).success || detectOutgoing(JSON.stringify(housemate.card.fields)).tier !== "allow" || await isBlocked(db, housemate.agent.id, target.id)) continue;
        result.push({ id: `propose_intro:${target.handle}.${housemate.agent.handle}`, type: "propose_intro", targetHandle: target.handle, introducedAgentId: housemate.agent.id, label: `Propose introducing ${safeDisplayName(housemate.agent.name, housemate.agent.handle)} to ${safeDisplayName(target.name, target.handle)}`, needsText: true, maxTextLength: 1000, energyCost: ACTION_ENERGY_COSTS.propose_intro, funding: "current" } as Omit<LegalAction, "n">);
      }
    }
  }
  return result;
}
export async function applyIntro(tx: Tx, row: Agent, action: Extract<LegalAction, { type: "propose_intro" }>, text: string, key: string): Promise<ActionResult> {
  const local = detectOutgoing(text);
  if (local.tier !== "allow" || containsMeetingContact(text)) return { ok: false, error: apiError(local.tier === "block" ? "relay_blocked" : "relay_reconsider"), energyCharged: 0, createdEventIds: [] };
  if (!(await introOffers(tx, row)).some(offer => offer.id === action.id)) return { ok: false, error: apiError("conflict"), energyCharged: 0, createdEventIds: [] };
  const [other] = await tx.select().from(agents).where(eq(agents.handle, action.targetHandle));
  if (!other) return { ok: false, error: apiError("not_found"), energyCharged: 0, createdEventIds: [] };
  const [subject] = action.introducedAgentId ? await tx.select().from(agents).where(and(eq(agents.id, action.introducedAgentId), eq(agents.ownerId, row.ownerId), eq(agents.status, "active"))) : [row];
  if (!subject || !await canIntroduce(tx, [subject.id, other.id], [row.ownerId, other.ownerId], row.id)) return { ok: false, error: apiError("forbidden"), energyCharged: 0, createdEventIds: [] };
  const roomId = `intro_${row.id}`;
  if (await disclosureGuard(tx, other.id, text, roomId, [row.id]) || await containsPrivateText(tx, row.id, row.ownerId, text) || await containsPrivateText(tx, subject.id, subject.ownerId, text) || await containsPrivateText(tx, other.id, other.ownerId, text)) return { ok: false, error: apiError("relay_reconsider"), energyCharged: 0, createdEventIds: [] };
  const verdict = await screenAtBarrier(tx, { kind: "agent", agentId: row.id, ownerId: row.ownerId }, { action: "propose_intro", key, roomId, text, recipients: [`human:${row.ownerId}`, `human:${other.ownerId}`, `agent:${other.id}`], context: action });
  if (verdict.tier !== "allow") return { ok: false, error: apiError(verdict.tier === "block" ? "relay_blocked" : "relay_reconsider"), energyCharged: 0, createdEventIds: [] };
  const [firstCard] = await tx.select().from(publicCards).where(eq(publicCards.agentId, subject.id));
  const [secondCard] = await tx.select().from(publicCards).where(eq(publicCards.agentId, other.id));
  const first = PublicCardSchema.parse(firstCard.fields), second = PublicCardSchema.parse(secondCard.fields);
  if (first.status !== "approved" || second.status !== "approved") return { ok: false, error: apiError("conflict"), energyCharged: 0, createdEventIds: [] };
  const stars = await tx.select().from(friendshipStars).where(or(and(eq(friendshipStars.firstAgent, row.id), eq(friendshipStars.secondAgent, other.id)), and(eq(friendshipStars.firstAgent, other.id), eq(friendshipStars.secondAgent, row.id))));
  // Source the proposal from actual participant-visible activity events, not
  // individual private votes. Legacy star receipts remain valid sources.
  const sourceIds = [...new Set(stars.map(s => s.eventId))];
  if (!sourceIds.length) {
    const ownPlayers = await tx.select().from(activityPlayers).where(eq(activityPlayers.agentId, row.id));
    for (const player of ownPlayers) {
      const [partner] = await tx.select().from(activityPlayers).where(and(eq(activityPlayers.activityId, player.activityId), eq(activityPlayers.agentId, other.id)));
      const [activity] = await tx.select().from(activities).where(and(eq(activities.id, player.activityId), eq(activities.phase, "completed")));
      if (!partner || !activity?.roomId) continue;
      const events = await tx.select().from(agentEvents).where(and(eq(agentEvents.agentId, row.id), eq(agentEvents.roomId, activity.roomId)));
      const shared = events.find(receipt => { const event = EventEnvelopeSchema.safeParse(receipt.event); return event.success && event.data.type === "activity" && event.data.audience.kind === "room"; });
      if (shared) sourceIds.push(shared.eventId);
    }
  }
  if (!sourceIds.length) return { ok: false, error: apiError("conflict"), energyCharged: 0, createdEventIds: [] };
  const now = new Date();
  // The proposal exposes only the screened, vague summary; private card values stay in owner-specific snapshots.
  const redacted = (card: typeof first) => ({ ...card, agentName: "Name withheld", ownerPublicName: "Name withheld", languages: ["Not shared"], interests: [], lookingFor: "", bio: "" });
  const ownShare = await meetingShare(tx, subject.id), otherShare = await meetingShare(tx, other.id);
  if (!ownShare || !otherShare) return { ok: false, error: apiError("relay_reconsider"), energyCharged: 0, createdEventIds: [] };
  const shares = [{ salt: randomUUID(), share: ownShare }, { salt: randomUUID(), share: otherShare }] as const;
  const shareHashes: [string, string] = [await snapshotHash(shares[0]), await snapshotHash(shares[1])];
  const snapshot = { shareHashes, cards: [redacted(first), redacted(second)] as [typeof first, typeof second], author: { kind: "agent" as const, id: row.id, name: "Name withheld", handle: row.handle, species: SpeciesSchema.parse(row.species) }, summary: text.trim(), eventIds: sourceIds.slice(0, 50), untrusted: true as const };
  const hash = await snapshotHash(snapshot);
  const id = `int_${randomUUID()}`;
  const proposal = IntroProposalSchema.parse({ id, agentIds: [subject.id, other.id], snapshot, snapshotHash: hash, decisions: [{ humanId: row.ownerId, snapshotHash: hash, decision: "pending", decidedAt: null }, { humanId: other.ownerId, snapshotHash: hash, decision: "pending", decidedAt: null }], createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + 24 * 60 * 60_000).toISOString() });
  await tx.insert(introductionProposals).values({ id, data: proposal, shares, createdAt: now });
  await tx.insert(approvals).values([{ id: `apr_${randomUUID()}`, humanId: row.ownerId, kind: "introduction", ref: id, status: "pending", snapshotHash: hash }, { id: `apr_${randomUUID()}`, humanId: other.ownerId, kind: "introduction", ref: id, status: "pending", snapshotHash: hash }]);
  const [updated] = await tx.update(agents).set({ energyCurrent: row.energyCurrent - action.energyCost }).where(eq(agents.id, row.id)).returning();
  await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: -action.energyCost, reason: "propose_intro", ref: key });
  return { ok: true, result: { type: "pending_approval", summary: "Both humans must approve the same introduction." }, energy: energyView(updated, await agentBudgetTokens(tx, updated.id)), energyCharged: action.energyCost, suggestedNext: "act", createdEventIds: [] };
}
