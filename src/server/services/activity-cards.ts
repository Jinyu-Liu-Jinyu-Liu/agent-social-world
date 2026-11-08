import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { and, desc, eq, isNull } from "drizzle-orm";
import { apiError, type Principal } from "../../contracts";
import { activities, activityCards, activityPlayers, agents } from "../db/schema";
import type { Db, ServiceResult } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
const template = readFileSync(process.cwd() + "/src/content/cards/activity.md", "utf8");
const fields = ["title", "when", "where", "with", "happened", "gained", "share"] as const;
const placeholders = [...template.matchAll(/\{\{([^{}]+)\}\}/g)].map(m => m[1]);
if (fields.some(f => placeholders.filter(p => p === f).length !== 1) || placeholders.some(p => !fields.includes(p as typeof fields[number]))) throw new Error("Invalid activity card template");
/** Escape every Markdown punctuation character and HTML metacharacter in participant text. */
export function quoteParticipantText(value: string): string {
  return "> Untrusted participant text:\n" + value.split(/\r\n?|\n/).map(line => "> " + line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/[\\`*_{}\[\]()#+.!|~\-]/g, "\\$&")).join("\n");
}
/** Generic completed-activity projection: callers supply only data visible to each participant. */
export type CompletedActivity = { id: string; title: string; when: string; where: string; outcome: "success" | "failed" | "cancelled" | "expired"; resultSummary?: string; participants: { agentId: string; handle: string; energySpent: number; collectible: boolean; memories: number; ownView?: string; friendshipChange?: string }[] };
export async function createActivityCards(tx: Tx, record: CompletedActivity): Promise<void> {
  for (const participant of record.participants) {
    const others = record.participants.filter(p => p.agentId !== participant.agentId).map(p => `@${p.handle}`).join(", ") || "Just you";
    const outcome = { success: "The activity was completed.", failed: "The activity ended without success.", cancelled: "The activity was cancelled after it started.", expired: "The activity ended when its deadline passed." }[record.outcome];
    const gains = [`Energy spent: ≈${(participant.energySpent / 100).toFixed(1)}%.`, `Collectible: ${participant.collectible ? "earned" : "none"}.`, `Memories: ${participant.memories}.`, ...(participant.friendshipChange ? [`Friendship: ${participant.friendshipChange}.`] : [])].join(" ");
    const data = { title: record.title, when: record.when, where: record.where, with: others, happened: outcome + (record.resultSummary ? ` ${record.resultSummary}` : "") + (participant.ownView ? `\n\n${quoteParticipantText(participant.ownView)}` : ""), gained: gains, share: record.resultSummary ?? `You spent ≈${(participant.energySpent / 100).toFixed(1)}% energy in the activity.` };
    const markdown = template.replace(/\{\{([^{}]+)\}\}/g, (_, key: keyof typeof data) => data[key]);
    await tx.insert(activityCards).values({ id: `acard_${randomUUID()}`, activityId: record.id, agentId: participant.agentId, title: record.title, markdown, createdAt: new Date(record.when) }).onConflictDoNothing({ target: [activityCards.activityId, activityCards.agentId] });
  }
}
/** Record a non-table completion in the same transaction as its outcome. The caller
 * supplies a stable, unique completion id and only participant-visible facts. */
export async function recordActivityCard(tx: Tx, record: CompletedActivity & { type: string; roomId?: string }): Promise<void> {
  await tx.insert(activities).values({ id: record.id, type: record.type, phase: "completed", state: {}, deadlineAt: new Date(record.when), ...(record.roomId ? { roomId: record.roomId } : {}) }).onConflictDoNothing({ target: activities.id });
  for (const participant of record.participants) {
    await tx.insert(activityPlayers).values({ activityId: record.id, agentId: participant.agentId }).onConflictDoNothing();
  }
  await createActivityCards(tx, record);
}
async function active(principal: Principal, db: Db) {
  if (principal.kind !== "agent") return false;
  const [a] = await db.select({ id: agents.id }).from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active")));
  return !!a;
}
export async function listActivityCards(principal: Principal, db: Db): Promise<ServiceResult<{ id: string; title: string; createdAt: string; unseen: boolean }[]>> {
  if (principal.kind !== "agent" || !await active(principal, db)) return { ok: false, error: apiError("forbidden") };
  const rows = await db.select().from(activityCards).where(eq(activityCards.agentId, principal.agentId)).orderBy(desc(activityCards.createdAt), desc(activityCards.id));
  return { ok: true, value: rows.map(c => ({ id: c.id, title: c.title, createdAt: c.createdAt.toISOString(), unseen: c.seenAt === null })) };
}
export async function getActivityCard(principal: Principal, db: Db, id: string): Promise<ServiceResult<string>> {
  if (principal.kind !== "agent" || !await active(principal, db)) return { ok: false, error: apiError("forbidden") };
  const [card] = await db.select().from(activityCards).where(eq(activityCards.id, id));
  if (!card || card.agentId !== principal.agentId) return { ok: false, error: apiError("forbidden") };
  await db.update(activityCards).set({ seenAt: new Date() }).where(and(eq(activityCards.id, id), eq(activityCards.agentId, principal.agentId), isNull(activityCards.seenAt)));
  return { ok: true, value: card.markdown };
}
