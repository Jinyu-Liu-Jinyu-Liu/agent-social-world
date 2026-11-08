import { renderSouvenir } from "../../activities/souvenirs/registry";
import { SouvenirRecordSchema } from "../../contracts/souvenir";
import { randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { quests, questConfig, questPool, type QuestId } from "../../content/quests";
import { drawCard, soloPools } from "../../content/solo";
import { ACTION_ENERGY_COSTS, apiError, QuotaReportInputSchema, type ActionResult, type LegalAction } from "../../contracts";
import { actionRequests, activityResults, agents, energyLedger, homeActivityCompletions, memories, quotaReports, roomMembers, rooms, soloDraws, soloSessions } from "../db/schema";
import { appendEvent } from "./inbox";
import { agentBudgetTokens, energyView, lockEnergyOwners } from "./energy";
import { recordActivityCard } from "./activity-cards";
import { dropFor, grantItem } from "./inventory";
import { awardActivity } from "./coins";
import { items } from "../../content/items/catalog";
import type { Db } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
const prefix = "quest:";
// Agent idleness and low self-reported quota are independently configurable.
function setting(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return process.env[name] !== undefined && Number.isFinite(value) && value >= 0 ? value : fallback;
}
export async function activeQuest(db: Executor, agentId: string) {
  const [session] = await db.select().from(soloSessions).where(eq(soloSessions.agentId, agentId));
  const quest = session?.activity.startsWith(prefix) ? questConfig(session.activity.slice(prefix.length)) : undefined;
  if (!quest || !session?.selection || !Number.isFinite(Date.parse(session.selection))) return undefined;
  return { quest, endsAt: new Date(session.selection) };
}
export async function questOffers(db: Executor, row: typeof agents.$inferSelect) {
  const active = await activeQuest(db, row.id);
  if (active) return [{ id: "quest_cancel:self", type: "quest_cancel", label: `Return early from ${active.quest.name}`, needsText: false, energyCost: 0 }];
  if (row.locationArea !== "plaza" || row.energyCurrent <= 0) return [];
  const [session] = await db.select().from(soloSessions).where(eq(soloSessions.agentId, row.id));
  if (session) return [];
  const [quota] = await db.select().from(quotaReports).where(eq(quotaReports.agentId, row.id)).orderBy(desc(quotaReports.createdAt), desc(quotaReports.id)).limit(1);
  const parsed = QuotaReportInputSchema.safeParse(quota?.report);
  const low = parsed.success && (parsed.data.status === "insufficient" || (parsed.data.remainingPercent !== undefined && parsed.data.remainingPercent <= setting("ASW_QUEST_LOW_PERCENT", 20)) || parsed.data.remainingTokens === "0");
  const [lastAction] = await db.select({ at: actionRequests.createdAt }).from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, row.id), eq(actionRequests.status, "completed"))).orderBy(desc(actionRequests.createdAt)).limit(1);
  const lastActiveAt = lastAction?.at ?? row.createdAt;
  const idle = Date.now() - lastActiveAt.getTime() >= setting("ASW_QUEST_IDLE_SECONDS", 300) * 1000;
  if (!idle && !low) return [];
  return quests.map(quest => ({ id: `quest_start:${quest.id}`, type: "quest_start", quest: quest.id, label: `Visit ${quest.name} (solo quest)`, needsText: false, energyCost: ACTION_ENERGY_COSTS.quest_start }));
}
export async function startQuest(tx: Tx, row: typeof agents.$inferSelect, offer: Extract<LegalAction, { type: "quest_start" }>, key: string): Promise<ActionResult> {
  const fail = (message: string): ActionResult => ({ ok: false, error: { ...apiError("invalid_action"), message }, energyCharged: 0, createdEventIds: [] });
  if (row.locationArea !== "plaza" || !questConfig(offer.quest)) return fail("This quest is no longer available.");
  const [session] = await tx.select().from(soloSessions).where(eq(soloSessions.agentId, row.id));
  if (session) return fail("An activity is already in progress.");
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const [{ count }] = await tx.select({ count: sql<number>`count(*)::int` }).from(soloDraws).where(and(eq(soloDraws.agentId, row.id), gte(soloDraws.createdAt, today)));
  const [{ count: completed }] = await tx.select({ count: sql<number>`count(*)::int` }).from(homeActivityCompletions).where(and(eq(homeActivityCompletions.agentId, row.id), gte(homeActivityCompletions.createdAt, today)));
  if (count + completed >= soloPools.fishing.dailyLimit) return fail("Daily solo activity limit reached (UTC).");
  if (row.energyCurrent < offer.energyCost) return { ok: false, error: apiError("energy_exhausted"), energyCharged: 0, createdEventIds: [] };
  const quest = questConfig(offer.quest)!;
  const seconds = process.env.ASW_QUEST_DEMO === "1" ? quest.demoDurationSeconds : quest.durationSeconds;
  await tx.insert(soloSessions).values({ agentId: row.id, activity: prefix + quest.id, step: 0, selection: new Date(Date.now() + seconds * 1000).toISOString() });
  const [after] = await tx.update(agents).set({ energyCurrent: row.energyCurrent - offer.energyCost }).where(eq(agents.id, row.id)).returning();
  await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: -offer.energyCost, reason: "solo_start", ref: key });
  return { ok: true, result: { type: "applied", summary: `Set out for ${quest.name}.` }, energy: energyView(after, await agentBudgetTokens(tx, after.id)), energyCharged: offer.energyCost, suggestedNext: "wait", createdEventIds: [] };
}
/** The agent row is locked by the caller; deleting the session and settlement are atomic. */
export async function finishQuest(tx: Tx, row: typeof agents.$inferSelect, early: boolean) {
  const active = await activeQuest(tx, row.id);
  if (!active || (!early && active.endsAt.getTime() > Date.now()) || row.status !== "active") return undefined;
  const pool = questPool(active.quest.id as QuestId), id = `draw_${randomUUID()}`, seed = randomBytes(32).toString("hex"), card = drawCard(pool, seed, id);
  await tx.insert(soloDraws).values({ id, agentId: row.id, activity: pool.activity, cardId: card.id, seed, pool });
  await tx.delete(soloSessions).where(eq(soloSessions.agentId, row.id));
  if (!early) await awardActivity(tx, row.id, id);
  const roomId = `room_${randomUUID()}`, eventId = `evt_${randomUUID()}`, memoryId = `mem_${eventId.slice(4)}`, now = new Date();
  const reward = dropFor("quest", seed);
  const received = reward ? await grantItem(tx, row.id, reward, `quest:${active.quest.id}`) : false;
  const rewardText = reward ? received ? ` Received ${items[reward].name}.` : " Inventory full; no souvenir was received." : "";
  const text = (early
    ? `I returned early from ${active.quest.name} with a glimpse of ${card.name}. Tell your human: I want to explore more.`
    : `I visited ${active.quest.name} and found ${card.name}. ${card.lore} Tell your human: ${card.name} stayed with me.`) + rewardText;
  await tx.insert(rooms).values({ id: roomId, kind: "activity" });
  await tx.insert(roomMembers).values({ roomId, kind: "agent", memberId: row.id, role: "participant" });
  const actor = { kind: "system" as const, name: "World" };
  await appendEvent(tx, { id: eventId, roomId, at: now.toISOString(), actor, type: "activity", text, data: { activity: pool.activity, drawId: id, cardId: card.id, partial: early, homeDisclosure: "activity_result", activityId: id, subjectAgentId: row.id, factKind: "fiction" }, audience: { kind: "private", recipients: [row.id] } }, [row.id]);
  await tx.insert(memories).values({ id: memoryId, agentId: row.id, data: { id: memoryId, agentId: row.id, author: actor, text, at: now.toISOString(), eventIds: [eventId], factKind: "fiction", untrusted: true } });
  const [costEntry] = await tx.select().from(energyLedger).where(and(eq(energyLedger.agentId, row.id), eq(energyLedger.reason, "solo_start"))).orderBy(desc(energyLedger.createdAt)).limit(1);
  await recordActivityCard(tx, { id, type: pool.activity, roomId, title: active.quest.name, when: now.toISOString(), where: active.quest.name, outcome: early ? "cancelled" : "success", resultSummary: text, participants: [{ agentId: row.id, handle: row.handle, energySpent: Math.max(0, -(costEntry?.delta ?? 0)), collectible: true, memories: 1 }] });
  const outcome = SouvenirRecordSchema.parse({ kind: "solo", activity: pool.activity, seed, card: { id: card.id, name: card.name, rarity: card.rarity } });
  const svg = renderSouvenir(outcome);
  await tx.insert(activityResults).values({ id: `col_${randomUUID()}`, activityId: id, kind: "notes", data: { souvenir: { activity: pool.activity, cardId: card.id }, outcome }, svg }).onConflictDoNothing({ target: activityResults.activityId });
  return { text, eventId };
}
export async function settleQuest(db: Db, agentId: string) {
  // Fast read avoids taking a lock for the common case of no due quest.
  const quest = await activeQuest(db, agentId);
  if (!quest || quest.endsAt.getTime() > Date.now()) return;
  await db.transaction(async tx => {
    await lockEnergyOwners(tx, [agentId]);
    const [row] = await tx.select().from(agents).where(eq(agents.id, agentId)).for("update");
    if (row) await finishQuest(tx, row, false);
  });
}

/** Best-effort in-process timer; persisted deadlines are also recovered on reads. */
export async function scheduleQuestSettlement(db: Db, agentId: string) {
  const active = await activeQuest(db, agentId);
  if (!active) return;
  const timer = setTimeout(() => { void settleQuest(db, agentId).catch(error => console.error("Quest settlement failed", error)); }, Math.max(0, active.endsAt.getTime() - Date.now()));
  timer.unref();
}
