import { eq, inArray } from "drizzle-orm";
import { apiError, type Principal } from "../../contracts";
import { approvals, blocks, humans, inventoryItems, reports, sharedMemories } from "../db/schema";
import { getHumanHome } from "./home";
import { projectSharedMemories } from "./shared-memory-projection";
import type { Db } from "./types";

/** Export only the owner's already visible projections and their own safety records. */
export async function exportAccount(principal: Principal, db: Db) {
  if (principal.kind !== "human") return { ok: false as const, error: apiError("forbidden") };
  const home = await getHumanHome(principal, db);
  if (!home.ok) return home;
  const owned = new Set(home.value.agents.map(({ agent }) => agent.id));
  const accepted = await db.select().from(sharedMemories).where(eq(sharedMemories.status, "mutually_accepted"));
  const visible = accepted.filter(row => Array.isArray(row.participantIds) && row.participantIds.some(id => typeof id === "string" && owned.has(id)) && home.value.friends.some(friend => friend.agentIds.every(id => (row.participantIds as unknown[]).includes(id))));
  const shared = await projectSharedMemories(db, visible);
  const [history, blocked, reported] = await Promise.all([
    db.select({ id: approvals.id, kind: approvals.kind, ref: approvals.ref, status: approvals.status, createdAt: approvals.createdAt }).from(approvals).where(eq(approvals.humanId, principal.humanId)),
    db.select({ targetAgentId: blocks.targetAgentId, createdAt: blocks.createdAt }).from(blocks).where(eq(blocks.ownerId, principal.humanId)),
    db.select({ id: reports.id, targetAgentId: reports.targetAgentId, reason: reports.reason, createdAt: reports.createdAt }).from(reports).where(eq(reports.ownerId, principal.humanId)),
  ]);
  const inventory = owned.size ? await db.select().from(inventoryItems).where(inArray(inventoryItems.agentId, [...owned])) : [];
  const [human] = await db.select({ adultAttestedAt: humans.adultAttestedAt }).from(humans).where(eq(humans.id, principal.humanId));
  return { ok: true as const, value: {
    account: { ...home.value.human, adultAttestedAt: human?.adultAttestedAt?.toISOString() ?? null },
    agents: home.value.agents.map(({ agent, card }) => ({ agent, card: card ?? null })),
    letters: home.value.letters, memories: home.value.memories, sharedMemories: shared,
    inventory, gifts: home.value.gifts ?? [], giftConsents: home.value.giftConsents ?? [],
    collectibles: home.value.collectibles, dreams: home.value.dreams, soloCards: home.value.soloCards ?? [], journal: home.value.journal ?? [],
    approvals: history, safety: { blocks: blocked, reports: reported },
  } };
}
