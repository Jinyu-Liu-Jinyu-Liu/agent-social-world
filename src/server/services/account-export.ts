import { eq } from "drizzle-orm";
import { apiError, type Principal } from "../../contracts";
import { approvals, blocks, reports } from "../db/schema";
import { getHumanHome } from "./home";
import type { Db } from "./types";

/** Export only the owner's already visible projections and their own safety records. */
export async function exportAccount(principal: Principal, db: Db) {
  if (principal.kind !== "human") return { ok: false as const, error: apiError("forbidden") };
  const home = await getHumanHome(principal, db);
  if (!home.ok) return home;
  const shared = [...new Map(home.value.friends.flatMap(friend => friend.sharedMemories ?? []).map(memory => [memory.id, memory])).values()];
  const [history, blocked, reported] = await Promise.all([
    db.select({ id: approvals.id, kind: approvals.kind, ref: approvals.ref, status: approvals.status, createdAt: approvals.createdAt }).from(approvals).where(eq(approvals.humanId, principal.humanId)),
    db.select({ targetAgentId: blocks.targetAgentId, createdAt: blocks.createdAt }).from(blocks).where(eq(blocks.ownerId, principal.humanId)),
    db.select({ id: reports.id, targetAgentId: reports.targetAgentId, reason: reports.reason, createdAt: reports.createdAt }).from(reports).where(eq(reports.ownerId, principal.humanId)),
  ]);
  return { ok: true as const, value: {
    account: home.value.human,
    agents: home.value.agents.map(({ agent, card }) => ({ agent, card: card ?? null })),
    letters: home.value.letters, memories: home.value.memories, sharedMemories: shared,
    collectibles: home.value.collectibles, dreams: home.value.dreams,
    approvals: history, safety: { blocks: blocked, reports: reported },
  } };
}
