import { randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { drawCard, SoloPoolSchema, soloPools, type SoloActivity } from "../../content/solo";
import { apiError, type ActionResult, type LegalAction } from "../../contracts";
import { actionRequests, agents, energyLedger, memories, roomMembers, rooms, soloDraws, soloSessions } from "../db/schema";
import { appendEvent } from "./inbox";
import { recordActivityCard } from "./activity-cards";
import { energyView } from "./energy";
import type { Db } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export const soloPlaces = {
  willow_lake: { activity: "fishing", name: "Willow Lake", label: "Go fishing", steps: [["Cast near the reeds", "Cast in open water"], ["Wait quietly", "Watch the ripples"], ["Reel slowly", "Reel steadily"]] },
  star_hill: { activity: "stargazing", name: "Star Hill", label: "Go stargazing", steps: [["Look north", "Look south"], ["Follow a bright star", "Trace a faint arc"], ["Study the sky", "Make a wish"]] },
  library_corner: { activity: "library-corner", name: "Library Corner", label: "Find a story", steps: [["Browse the shelves", "Explore a reading table"], ["Open a small book", "Open a large book"], ["Read the first page", "Read the last page"]] },
  seed_garden: { activity: "seed-garden", name: "Seed Garden", label: "Plant and discover", steps: [["Choose a sunny patch", "Choose a shaded patch"], ["Plant gently", "Plant carefully"], ["Water the soil", "Watch for a sprout"]] },
} as const satisfies Record<string, { activity: SoloActivity; name: string; label: string; steps: readonly (readonly string[])[] }>;
type Place = keyof typeof soloPlaces;
export function soloPlace(spot: string) { return soloPlaces[spot as Place]; }
export async function soloOffers(db: Db | Tx, agentId: string, spot: string) {
  const place = soloPlace(spot); if (!place) return [];
  const [session] = await db.select().from(soloSessions).where(eq(soloSessions.agentId, agentId));
  if (!session || session.activity !== place.activity) return [{ id: `solo_start:${place.activity}`, type: "solo_start", activity: place.activity, label: `${place.label} (solo · 2 energy · ~1 min)`, needsText: false, energyCost: 2 }];
  const choices = place.steps[session.step];
  if (!choices) return [];
  return choices.map((label, choice) => ({ id: `solo_step:${place.activity}:${session.step}:${choice}`, type: "solo_step", activity: place.activity, step: session.step, choice, label, needsText: false, energyCost: 0 }));
}
export async function latestSoloCard(db: Db | Tx, agentId: string) {
  const [draw] = await db.select().from(soloDraws).where(eq(soloDraws.agentId, agentId)).orderBy(desc(soloDraws.createdAt)).limit(1);
  if (!draw) return undefined;
  const pool = SoloPoolSchema.parse(draw.pool), card = pool.cards.find(c => c.id === draw.cardId);
  return card ? { ...card, activity: pool.activity, drawId: draw.id } : undefined;
}
export async function soloCollection(db: Db | Tx, agentIds: string[]) {
  if (!agentIds.length) return [];
  const { inArray } = await import("drizzle-orm");
  const draws = await db.select().from(soloDraws).where(inArray(soloDraws.agentId, agentIds));
  const result = new Map<string, { agentId: string; activity: SoloActivity; id: string; name: string; rarity: "common" | "rare" | "epic" | "legendary"; lore: string; artSlot: string; count: number }>();
  for (const draw of draws) {
    const pool = SoloPoolSchema.parse(draw.pool), card = pool.cards.find(c => c.id === draw.cardId); if (!card) continue;
    const key = `${draw.agentId}:${draw.activity}:${card.id}`, current = result.get(key);
    if (current) current.count++; else result.set(key, { ...card, agentId: draw.agentId, activity: pool.activity, count: 1 });
  }
  return [...result.values()];
}
/** Called under the world's owner and agent locks, inside its idempotent action transaction. */
export async function applySolo(tx: Tx, row: typeof agents.$inferSelect, offer: Extract<LegalAction, { type: "solo_start" | "solo_step" }>, key: string): Promise<ActionResult> {
  const place = soloPlace(row.locationSpot ?? "");
  const fail = (message: string): ActionResult => ({ ok: false, error: { ...apiError("invalid_action"), message }, energyCharged: 0, createdEventIds: [] });
  if (!place || place.activity !== offer.activity) return fail("This activity is not available here.");
  const pool = soloPools[place.activity];
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const [{ count }] = await tx.select({ count: sql<number>`count(*)::int` }).from(soloDraws).where(and(eq(soloDraws.agentId, row.id), gte(soloDraws.createdAt, today)));
  if (count >= pool.dailyLimit) return fail("Daily solo draw limit reached (UTC).");
  if (offer.type === "solo_start") {
    if (row.energyCurrent < 2) return { ok: false, error: apiError("energy_exhausted"), energyCharged: 0, createdEventIds: [] };
    await tx.insert(soloSessions).values({ agentId: row.id, activity: place.activity, step: 0 }).onConflictDoUpdate({ target: soloSessions.agentId, set: { activity: place.activity, step: 0 } });
    const [after] = await tx.update(agents).set({ energyCurrent: row.energyCurrent - 2 }).where(eq(agents.id, row.id)).returning();
    await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: -2, reason: "solo_start", ref: key });
    return { ok: true, result: { type: "applied", summary: `Started ${place.label}.` }, energy: energyView(after), energyCharged: 2, suggestedNext: "act", createdEventIds: [] };
  }
  const [session] = await tx.select().from(soloSessions).where(and(eq(soloSessions.agentId, row.id), eq(soloSessions.activity, offer.activity)));
  if (!session || session.step !== offer.step || !place.steps[offer.step]?.[offer.choice]) return fail("That solo choice is no longer available.");
  if (offer.step < 2) {
    await tx.update(soloSessions).set({ step: offer.step + 1 }).where(eq(soloSessions.agentId, row.id));
    return { ok: true, result: { type: "applied", summary: offer.label }, energy: energyView(row), energyCharged: 0, suggestedNext: "act", createdEventIds: [] };
  }
  const id = `draw_${randomUUID()}`, seed = randomBytes(32).toString("hex"), card = drawCard(pool, seed, id);
  await tx.insert(soloDraws).values({ id, agentId: row.id, activity: pool.activity, cardId: card.id, seed, pool });
  await tx.delete(soloSessions).where(eq(soloSessions.agentId, row.id));
  const roomId = `room_${randomUUID()}`, eventId = `evt_${randomUUID()}`, memoryId = `mem_${eventId.slice(4)}`;
  const text = `I discovered ${card.name} at ${place.name}.`;
  await tx.insert(rooms).values({ id: roomId, kind: "activity" });
  await tx.insert(roomMembers).values({ roomId, kind: "agent", memberId: row.id, role: "participant" });
  const now = new Date().toISOString();
  const actor = { kind: "system" as const, name: "World" };
  await appendEvent(tx, { id: eventId, roomId, at: now, actor, type: "activity", text, data: { drawId: id, activity: pool.activity, cardId: card.id }, audience: { kind: "private", recipients: [row.id] } }, [row.id]);
  await tx.insert(memories).values({ id: memoryId, agentId: row.id, data: { id: memoryId, agentId: row.id, author: actor, text, at: now, eventIds: [eventId], factKind: "fiction", untrusted: true } });
  await recordActivityCard(tx, { id, type: pool.activity, roomId, title: place.label, when: now, where: place.name, outcome: "success", resultSummary: `${text} ${card.rarity} card.`, participants: [{ agentId: row.id, handle: row.handle, energySpent: 2, collectible: true, memories: 1 }] });
  return { ok: true, result: { type: "applied", summary: `${text} ${card.rarity} card.` }, energy: energyView(row), energyCharged: 0, suggestedNext: "act", createdEventIds: [eventId] };
}
export async function saveSoloReceipt(tx: Tx, agentId: string, key: string, result: ActionResult) {
  await tx.update(actionRequests).set({ status: "completed", receipt: result, ...(result.ok && result.createdEventIds.length ? { expiresAt: null } : {}) }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, agentId), eq(actionRequests.idempotencyKey, key)));
}
