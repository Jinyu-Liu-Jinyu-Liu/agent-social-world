import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { DisclosureFieldsSchema, IntroProposalSchema, MeetingShareSchema, PublicCardSchema, snapshotHash } from "../../contracts";
import { agents, humans, introductionProposals, ownerDisclosures, publicCards } from "../db/schema";
import { detectOutgoing } from "../safety/detector";
import { containsMeetingContact } from "./meeting-contact";
import { projectDisclosure, projectPublicCard } from "./owner-disclosure";
import type { Db } from "./types";

type Executor = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];
const StoredSharesSchema = z.tuple([z.object({ salt: z.uuid(), share: MeetingShareSchema }).strict(), z.object({ salt: z.uuid(), share: MeetingShareSchema }).strict()]);

/** Snapshot only owner-approved card and visit fields; fail closed on unsafe text. */
export async function meetingShare(db: Executor, agentId: string) {
  const [identity] = await db.select({ agent: agents, human: humans }).from(agents).innerJoin(humans, eq(humans.id, agents.ownerId)).where(eq(agents.id, agentId));
  if (!identity) return undefined;
  const safeName = (name: string) => detectOutgoing(name).tier === "allow" && !containsMeetingContact(name) ? name : "Name withheld";
  const [stored] = await db.select().from(publicCards).where(eq(publicCards.agentId, agentId));
  const card = PublicCardSchema.safeParse(stored?.fields);
  if (!stored || stored.status !== "approved" || !card.success || card.data.status !== "approved") return undefined;
  const [disclosure] = await db.select().from(ownerDisclosures).where(eq(ownerDisclosures.agentId, agentId));
  const parsed = DisclosureFieldsSchema.safeParse(disclosure?.confirmedAt ? disclosure.fields : {});
  if (!parsed.success) return undefined;
  const projected = projectPublicCard(card.data, parsed.data);
  // Legacy cards have no confirmed disclosure policy for free-form text.
  if (!disclosure?.confirmedAt) { projected.bio = ""; projected.lookingFor = ""; }
  const share = MeetingShareSchema.parse({ agentId, ownerId: identity.human.id, ownerName: safeName(identity.human.publicName), agentName: safeName(identity.agent.name), card: projected, fields: projectDisclosure(parsed.data, "visit") });
  const visibleText = [share.agentName, share.ownerName, share.card.agentName, share.card.ownerPublicName, ...share.card.languages, ...share.card.interests, share.card.bio, share.card.lookingFor, ...Object.values(share.fields).flat()];
  return visibleText.some(containsMeetingContact) ? undefined : share;
}

/** Verify both commitments before returning any private snapshot data. */
export async function verifiedMeetingShares(value: unknown, hashes: readonly string[], agentIds: readonly string[]) {
  const parsed = StoredSharesSchema.safeParse(value);
  if (!parsed.success || hashes.length !== 2 || agentIds.length !== 2) return undefined;
  for (let i = 0; i < 2; i++) {
    if (parsed.data[i].share.agentId !== agentIds[i] || await snapshotHash(parsed.data[i]) !== hashes[i]) return undefined;
  }
  return parsed.data.map(item => item.share);
}

/** Changes after consent fail closed until a new proposal is approved. */
export async function currentMeetingShare(db: Executor, saved: z.infer<typeof MeetingShareSchema>) {
  const current = await meetingShare(db, saved.agentId);
  return current && await snapshotHash(current) === await snapshotHash(saved) ? saved : undefined;
}

/** New rooms stop sending if either owner changes a consent-bound share. */
export async function meetingSnapshotCurrent(db: Executor, roomId: string) {
  const [stored] = await db.select().from(introductionProposals).where(sql`${introductionProposals.data}->>'roomId' = ${roomId}`);
  // Existing rooms predate share commitments and retain their previous behavior.
  if (!stored) return true;
  const proposal = IntroProposalSchema.safeParse(stored.data);
  if (!proposal.success || proposal.data.roomId !== roomId || await snapshotHash(proposal.data.snapshot) !== proposal.data.snapshotHash) return false;
  if (!proposal.data.snapshot.shareHashes) return true;
  if (!proposal.data.decisions.every(decision => decision.decision === "accepted")) return false;
  const shares = await verifiedMeetingShares(stored.shares, proposal.data.snapshot.shareHashes, proposal.data.agentIds);
  return !!shares && (await Promise.all(shares.map(share => currentMeetingShare(db, share)))).every(Boolean);
}
