import { and, eq, gt, isNull } from "drizzle-orm";
import { apiError, type Principal } from "../../contracts";
import { agents, pairCooldowns, roomEpochs } from "../db/schema";
import type { Db, ServiceResult } from "./types";
import { isBlocked } from "./safety";
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export const pairIds = (a: string, b: string) => [a, b].sort() as [string, string];
/** Caller holds both agent rows in sorted order before taking this room lock. */
export async function takeTurn(tx: Tx, roomId: string, senderId: string): Promise<ServiceResult<void>> {
  const [epoch] = await tx.select().from(roomEpochs).where(and(eq(roomEpochs.roomId, roomId), isNull(roomEpochs.closedAt))).for("update");
  if (!epoch || ![epoch.firstAgent, epoch.secondAgent].includes(senderId)) return { ok: false, error: apiError("forbidden") };
  if (epoch.lastSender === senderId && epoch.consecutive >= 2) return { ok: false, error: apiError("invalid_action") };
  await tx.update(roomEpochs).set({ lastSender: senderId, consecutive: epoch.lastSender === senderId ? epoch.consecutive + 1 : 1 }).where(eq(roomEpochs.id, epoch.id));
  return { ok: true, value: undefined };
}
export async function canInvite(tx: Tx, principal: Extract<Principal, {kind:"agent"}>, targetId: string): Promise<boolean> {
  if (principal.agentId === targetId) return false;
  const [a, b] = pairIds(principal.agentId, targetId);
  const [cooldown] = await tx.select().from(pairCooldowns).where(and(eq(pairCooldowns.firstAgent, a), eq(pairCooldowns.secondAgent, b), gt(pairCooldowns.expiresAt, new Date())));
  const [target] = await tx.select().from(agents).where(and(eq(agents.id, targetId), eq(agents.status, "active")));
  return !!target && !cooldown && !await isBlocked(tx, principal.agentId, targetId);
}
