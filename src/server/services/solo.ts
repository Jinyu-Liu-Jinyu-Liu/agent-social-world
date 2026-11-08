import type { SoloSouvenir } from "../../activities/souvenirs";
import { renderSouvenir } from "../../activities/souvenirs/registry";
import { drawWorldEvent, eventTables, type WorldEvent } from "../../activities/engine/world-events";
import { randomBytes, randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { drawCard, SoloPoolSchema, soloPools, type SoloActivity } from "../../content/solo";
import bathConfig from "../../content/solo/bath.json";
import { ACTION_ENERGY_COSTS, apiError, CollectibleSchema, type ActionResult, type LegalAction } from "../../contracts";
import { actionRequests, activityResults, agents, collectibles, collectibleHolders, inventoryItems, legacyCardOwners, energyLedger, homeActivityCompletions, homeActivityState, memories, roomMembers, rooms, soloDraws, soloSessions } from "../db/schema";
import { appendEvent } from "./inbox";
import { recordActivityCard } from "./activity-cards";
import { journalReceipt } from "./homecoming";
import { canPlaceCollectible, dropFor, grantItem } from "./inventory";
import { awardActivity } from "./coins";
import { items } from "../../content/items/catalog";
import { agentBudgetTokens, energyView } from "./energy";
import type { Db } from "./types";
import { SouvenirRecordSchema, type SouvenirRecord } from "../../contracts/souvenir";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Activity = keyof typeof soloPools | "bath" | "arrange";
type Place = { activity: Activity; name: string; label: string; steps: readonly (readonly string[])[] };
export const soloPlaces: Record<string, readonly Place[]> = {
  willow_lake: [{ activity: "fishing", name: "Willow Lake", label: "Go fishing", steps: [["Cast near the reeds", "Cast in open water"], ["Wait quietly", "Watch the ripples"], ["Reel slowly", "Reel steadily"]] }],
  star_hill: [{ activity: "stargazing", name: "Star Hill", label: "Go stargazing", steps: [["Look north", "Look south"], ["Follow a bright star", "Trace a faint arc"], ["Study the sky", "Make a wish"]] }],
  library_corner: [{ activity: "library-corner", name: "Library Corner", label: "Find a story", steps: [["Browse the shelves", "Explore a reading table"], ["Open a small book", "Open a large book"], ["Read the first page", "Read the last page"]] }],
  seed_garden: [{ activity: "seed-garden", name: "Seed Garden", label: "Plant and discover", steps: [["Choose a sunny patch", "Choose a shaded patch"], ["Plant gently", "Plant carefully"], ["Water the soil", "Watch for a sprout"]] }],
  kitchen: [{ activity: "kitchen", name: "Kitchen", label: "Cook something", steps: [["Choose berries and flour", "Choose herbs and vegetables"], ["Cook slowly", "Cook with a flourish"]] }],
  bathroom: [{ activity: "bath", name: "Bathroom", label: "Take a warm bath", steps: [["Run warm water", "Add a little steam"], ["Relax quietly", "Watch the bubbles"]] }],
  living_room: [
    { activity: "music", name: "Living room", label: "Listen to music", steps: [["Choose a gentle melody", "Choose a lively melody"]] },
    { activity: "short-story", name: "Living room", label: "Read a short story", steps: [["Choose a slim book", "Choose a colorful book"]] },
    { activity: "arrange", name: "Living room", label: "Arrange collectibles", steps: [] },
  ],
};
const homeRooms = ["kitchen", "bathroom", "living_room"] as const;
async function ownedItems(db: Db | Tx, agentId: string) {
  const rows = await db.select({ item: collectibles }).from(collectibleHolders).innerJoin(collectibles, eq(collectibleHolders.collectibleId, collectibles.id)).where(eq(collectibleHolders.agentId, agentId)).orderBy(asc(collectibles.id)).limit(128);
  return rows.flatMap(({ item }) => { const parsed = CollectibleSchema.safeParse(item.data); return parsed.success ? [parsed.data] : []; });
}
export async function soloOffers(db: Db | Tx, agentId: string, spot: string) {
  const places = soloPlaces[spot]; if (!places) return [];
  const [session] = await db.select().from(soloSessions).where(eq(soloSessions.agentId, agentId));
  const active = places.find(p => p.activity === session?.activity);
  if (!active) {
    const available = (await ownedItems(db, agentId)).length > 0;
    return places.filter(p => p.activity !== "arrange" || available).map(p => ({ id: `solo_start:${p.activity}`, type: "solo_start", activity: p.activity, label: `${p.label} (solo · ~1 min)`, needsText: false, energyCost: ACTION_ENERGY_COSTS.solo_start }));
  }
  if (active.activity === "arrange") {
    if (session.step === 0) return (await ownedItems(db, agentId)).map((item, choice) => ({ id: `solo_step:arrange:0:${choice}:${item.id}`, type: "solo_step", activity: "arrange", step: 0, choice, label: `Choose ${item.title}`.slice(0, 160), needsText: false, energyCost: 0 }));
    return homeRooms.map((room, choice) => ({ id: `solo_step:arrange:1:${choice}:${session.selection}`, type: "solo_step", activity: "arrange", step: 1, choice, label: `Place in ${room.replaceAll("_", " ")}`, needsText: false, energyCost: 0 }));
  }
  return (active.steps[session.step] ?? []).map((label, choice) => ({ id: `solo_step:${active.activity}:${session.step}:${choice}`, type: "solo_step", activity: active.activity, step: session.step, choice, label, needsText: false, energyCost: 0 }));
}
export async function latestSoloCard(db: Db | Tx, agentId: string) {
  const [draw] = await db.select().from(soloDraws).where(eq(soloDraws.agentId, agentId)).orderBy(desc(soloDraws.createdAt)).limit(1);
  if (!draw) return undefined;
  const pool = SoloPoolSchema.parse(draw.pool), card = pool.cards.find(c => c.id === draw.cardId);
  return card ? { ...card, activity: pool.activity, drawId: draw.id } : undefined;
}
export async function soloCollection(db: Db | Tx, agentIds: string[]) {
  if (!agentIds.length) return [];
  const draws = await db.select({ draw: soloDraws, claim: legacyCardOwners }).from(soloDraws).leftJoin(legacyCardOwners, eq(legacyCardOwners.drawId, soloDraws.id)).where(or(inArray(legacyCardOwners.ownerId, agentIds), and(isNull(legacyCardOwners.drawId), inArray(soloDraws.agentId, agentIds))));
  const result = new Map<string, { agentId: string; activity: SoloActivity; id: string; name: string; rarity: "common" | "rare" | "epic" | "legendary"; lore: string; artSlot: string; count: number }>();
  for (const { draw, claim } of draws) {
    const ownerId = claim ? claim.ownerId : draw.agentId; if (!ownerId) continue;
    const pool = SoloPoolSchema.parse(draw.pool), card = pool.cards.find(c => c.id === draw.cardId); if (!card) continue;
    const key = `${ownerId}:${draw.activity}:${card.id}`, current = result.get(key);
    if (current) current.count++; else result.set(key, { ...card, agentId: ownerId, activity: pool.activity, count: 1 });
  }
  return [...result.values()];
}
/** Called under the world's owner and agent locks, inside its idempotent action transaction. */
/** Add a bite prompt using the existing ripple weight; the weather flag is persisted with the seed. */
export function fishingEvents(drizzle: boolean): readonly WorldEvent[] {
  const table = eventTables.fishing;
  const ripple = table.find(event => event.id === "ripple");
  return drizzle && ripple ? [...table, { ...ripple, id: "drizzle-bite", text: "In the light rain, a fish nibbles at the line." }] : table;
}
export async function applySolo(tx: Tx, row: typeof agents.$inferSelect, offer: Extract<LegalAction, { type: "solo_start" | "solo_step" }>, key: string, drizzle = false, weatherSnapshot?: Extract<SouvenirRecord, { kind: "stargazing" }>["weather"]): Promise<ActionResult> {
  const spot = row.locationArea === "home" ? row.homeRoom : row.locationArea === "plaza" ? row.locationSpot?.replace(/^place_/, "") : null;
  const place = soloPlaces[spot ?? ""]?.find(p => p.activity === offer.activity);
  const fail = (message: string): ActionResult => ({ ok: false, error: { ...apiError("invalid_action"), message }, energyCharged: 0, createdEventIds: [] });
  if (!place) return fail("This activity is not available here.");
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const [{ count }] = await tx.select({ count: sql<number>`count(*)::int` }).from(soloDraws).where(and(eq(soloDraws.agentId, row.id), gte(soloDraws.createdAt, today)));
  const [{ count: completed }] = await tx.select({ count: sql<number>`count(*)::int` }).from(homeActivityCompletions).where(and(eq(homeActivityCompletions.agentId, row.id), gte(homeActivityCompletions.createdAt, today)));
  if (count + completed >= soloPools.fishing.dailyLimit) return fail("Daily solo activity limit reached (UTC).");
  if (place.activity === "bath") {
    const [state] = await tx.select().from(homeActivityState).where(and(eq(homeActivityState.agentId, row.id), eq(homeActivityState.room, "bathroom")));
    if (state && Date.now() - state.completedAt.getTime() < bathConfig.cooldownMinutes * 60_000) return fail("A warm bath is available once per hour.");
  }
  if (offer.type === "solo_start") {
    if (place.activity === "arrange" && !(await ownedItems(tx, row.id)).length) return fail("There are no collectibles to arrange.");
    if (row.energyCurrent < offer.energyCost) return { ok: false, error: apiError("energy_exhausted"), energyCharged: 0, createdEventIds: [] };
    const rawSeed = eventTables[place.activity] ? `${place.activity === "fishing" && drizzle ? "drizzle:" : ""}${randomBytes(32).toString("hex")}` : null;
    const eventSeed = place.activity === "stargazing" && weatherSnapshot ? JSON.stringify({ seed: rawSeed, weather: weatherSnapshot }) : rawSeed;
    await tx.insert(soloSessions).values({ agentId: row.id, activity: place.activity, step: 0, selection: eventSeed }).onConflictDoUpdate({ target: soloSessions.agentId, set: { activity: place.activity, step: 0, selection: eventSeed } });
    const [after] = await tx.update(agents).set({ energyCurrent: row.energyCurrent - offer.energyCost }).where(eq(agents.id, row.id)).returning();
    await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: -offer.energyCost, reason: "solo_start", ref: key });
    return { ok: true, result: { type: "applied", summary: `Started ${place.label}.` }, energy: energyView(after, await agentBudgetTokens(tx, after.id)), energyCharged: offer.energyCost, suggestedNext: "act", createdEventIds: [] };
  }
  const [session] = await tx.select().from(soloSessions).where(and(eq(soloSessions.agentId, row.id), eq(soloSessions.activity, offer.activity)));
  if (!session || session.step !== offer.step) return fail("That solo choice is no longer available.");
  if (place.activity === "arrange" && offer.step === 0) {
    const item = (await ownedItems(tx, row.id))[offer.choice];
    if (!item || !offer.id.endsWith(`:${item.id}`)) return fail("That collectible is no longer available.");
    await tx.update(soloSessions).set({ step: 1, selection: item.id }).where(eq(soloSessions.agentId, row.id));
    return { ok: true, result: { type: "applied", summary: offer.label }, energy: energyView(row, await agentBudgetTokens(tx, row.id)), energyCharged: 0, suggestedNext: "act", createdEventIds: [] };
  }
  if (place.activity !== "arrange" && !place.steps[offer.step]?.[offer.choice]) return fail("That solo choice is no longer available.");
  let eventSeed = session.selection, observedWeather: Extract<SouvenirRecord, { kind: "stargazing" }>["weather"];
  if (place.activity === "stargazing" && session.selection?.startsWith("{")) {
    try { const saved = JSON.parse(session.selection) as { seed?: unknown; weather?: unknown }; if (typeof saved.seed === "string") eventSeed = saved.seed; const weather = SouvenirRecordSchema.safeParse({ kind: "stargazing", seed: "validation", card: { id: "validation", name: "validation", rarity: "common" }, weather: saved.weather }); if (weather.success && weather.data.kind === "stargazing") observedWeather = weather.data.weather; } catch { /* Legacy session: retain the original seed. */ }
  }
  const eventTable = place.activity === "fishing" ? fishingEvents(session.selection?.startsWith("drizzle:") ?? false) : eventTables[place.activity];
  const event = eventSeed && eventTable ? drawWorldEvent(eventTable, eventSeed, 0) : undefined;
  const nextEvent = event && eventSeed ? drawWorldEvent(eventTable, eventSeed, 1, [{ id: event.id, step: 0 }]) : undefined;
  if (place.activity !== "arrange" && offer.step < place.steps.length - 1) {
    await tx.update(soloSessions).set({ step: offer.step + 1 }).where(eq(soloSessions.agentId, row.id));
    return { ok: true, result: { type: "applied", summary: (offer.step === 0 ? event : nextEvent) ? `${offer.label}. ${(offer.step === 0 ? event : nextEvent)!.text}` : offer.label }, energy: energyView(row, await agentBudgetTokens(tx, row.id)), energyCharged: 0, suggestedNext: "act", createdEventIds: [] };
  }
  let text: string, summary: string, after = row;
  let souvenirCard: SoloSouvenir["card"];
  let souvenirSeed = session.selection ?? key;
  const data: Record<string, string> = { activity: place.activity };
  if (place.activity === "arrange") {
    const room = homeRooms[offer.choice];
    const item = (await ownedItems(tx, row.id)).find(i => i.id === session.selection);
    if (offer.step !== 1 || !room || !item) return fail("That collectible is no longer available.");
    if (!await canPlaceCollectible(tx, row.id, item.id, room)) return fail("That room is full.");
    await tx.update(collectibleHolders).set({ placement: room }).where(and(eq(collectibleHolders.agentId, row.id), eq(collectibleHolders.collectibleId, item.id)));
    await tx.update(inventoryItems).set({ location: room }).where(and(eq(inventoryItems.agentId, row.id), eq(inventoryItems.source, `legacy:collectible:${item.id}`)));
    text = `I placed ${item.title} in the ${room.replaceAll("_", " ")}.`; summary = `arranged ${item.title}`;
  } else if (place.activity === "bath") {
    const restored = Math.min(bathConfig.energyRestore * 100, row.energyMax - row.energyReserved - row.energyCurrent);
    if (restored) {
      [after] = await tx.update(agents).set({ energyCurrent: row.energyCurrent + restored }).where(eq(agents.id, row.id)).returning();
      await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: restored, reason: "warm_bath", ref: key });
    }
    text = `I took a warm bath and imagined ${bathConfig.dreamSeed}.`; summary = "took a warm bath";
  } else {
    const pool = soloPools[place.activity], id = `draw_${randomUUID()}`, seed = randomBytes(32).toString("hex"), card = drawCard(pool, seed, id);
    await tx.insert(soloDraws).values({ id, agentId: row.id, activity: pool.activity, cardId: card.id, seed, pool });
    Object.assign(data, { drawId: id, cardId: card.id, rarity: card.rarity });
    const drop = dropFor(place.activity, seed);
    if (drop) { const received = await grantItem(tx, row.id, drop, place.activity); data.itemDrop = drop; data.itemReceived = String(received); }
    souvenirCard = card; souvenirSeed = seed;
    text = place.activity === "kitchen" ? `I cooked ${card.name}.` : place.activity === "music" ? `I listened to ${card.name}.` : place.activity === "short-story" ? `I read ${card.name}.` : `I discovered ${card.name} at ${place.name}.`;
    if (data.itemDrop) text += data.itemReceived === "true" ? ` Received ${items[data.itemDrop].name}.` : " Inventory full; no item was received.";
    summary = place.activity === "kitchen" ? `cooked ${card.name}` : place.activity === "music" ? `listened to ${card.name}` : `read ${card.name}`;
  }
  if (event) { text = `${text} ${event.text}${nextEvent ? ` ${nextEvent.text}` : ""}`; Object.assign(data, { worldEvent: event.id, eventEffect: event.effect, ...(nextEvent ? { nextWorldEvent: nextEvent.id, nextEventEffect: nextEvent.effect } : {}) });
    const reward = dropFor("event", `${eventSeed}:${event.id}`);
    if (reward) { const received = await grantItem(tx, row.id, reward, `event:${event.id}`); text += received ? ` Event reward: ${items[reward].name}.` : " Inventory full; no event reward was received."; }
  }
  if (place.activity === "bath" || place.activity === "arrange") await tx.insert(homeActivityCompletions).values({ id: `hac_${randomUUID()}`, agentId: row.id, activity: place.activity });
  await tx.delete(soloSessions).where(eq(soloSessions.agentId, row.id));
  await awardActivity(tx, row.id, `solo:${key}`);
  const roomId = `room_${randomUUID()}`, eventId = `evt_${randomUUID()}`, memoryId = `mem_${eventId.slice(4)}`;
  await tx.insert(rooms).values({ id: roomId, kind: "activity" });
  await tx.insert(roomMembers).values({ roomId, kind: "agent", memberId: row.id, role: "participant" });
  const now = new Date(), actor = { kind: "system" as const, name: "World" };
  if (data.rarity) text += ` ${data.rarity} card.`;
  Object.assign(data, { homeDisclosure: "activity_result", activityId: data.drawId ?? eventId, subjectAgentId: row.id, factKind: "fiction" });
  await appendEvent(tx, { id: eventId, roomId, at: now.toISOString(), actor, type: "activity", text, data, audience: { kind: "private", recipients: [row.id] } }, [row.id]);
  await tx.insert(memories).values({ id: memoryId, agentId: row.id, data: { id: memoryId, agentId: row.id, author: actor, text, at: now.toISOString(), eventIds: [eventId], factKind: "fiction", untrusted: true } });
  if (row.locationArea === "home" && spot) await tx.insert(homeActivityState).values({ agentId: row.id, room: spot, summary, completedAt: now, dreamSeedMemoryId: place.activity === "bath" ? memoryId : null }).onConflictDoUpdate({ target: [homeActivityState.agentId, homeActivityState.room], set: { summary, completedAt: now, dreamSeedMemoryId: place.activity === "bath" ? memoryId : null } });
  const resultSummary = text;
  const [costEntry] = await tx.select().from(energyLedger).where(and(eq(energyLedger.agentId, row.id), eq(energyLedger.reason, "solo_start"))).orderBy(desc(energyLedger.createdAt)).limit(1);
  await recordActivityCard(tx, { id: data.drawId ?? eventId, type: place.activity, roomId, title: place.label, when: now.toISOString(), where: place.name, outcome: "success", resultSummary, participants: [{ agentId: row.id, handle: row.handle, energySpent: Math.max(0, -(costEntry?.delta ?? 0)), collectible: !!data.drawId, memories: 1 }] });
  if (place.activity !== "arrange") {
    const souvenir: SoloSouvenir = { activity: place.activity, seed: souvenirSeed, ...(souvenirCard ? { card: souvenirCard } : {}), events: [event, nextEvent].filter((e): e is NonNullable<typeof e> => !!e).map(e => ({ id: e.id, text: e.text })) };
    const card = souvenirCard && { id: souvenirCard.id, name: souvenirCard.name, rarity: souvenirCard.rarity };
    const rawOutcome = place.activity === "bath" ? { kind: "bath", seed: souvenirSeed } : !card ? undefined : place.activity === "stargazing" ? { kind: "stargazing", seed: souvenirSeed, card, ...(observedWeather ? { weather: observedWeather } : {}) } : place.activity === "fishing" ? { kind: "fishing", seed: souvenirSeed, card, fishCaught: card.id } : place.activity === "seed-garden" ? { kind: "seed-garden", seed: souvenirSeed, card, growthStage: "seed" } : { kind: "solo", activity: place.activity, seed: souvenirSeed, card };
    const outcome = SouvenirRecordSchema.parse(rawOutcome);
    const svg = renderSouvenir(outcome);
    await tx.insert(activityResults).values({ id: `col_${randomUUID()}`, activityId: data.drawId ?? eventId, kind: "notes", data: { souvenir, outcome }, svg }).onConflictDoNothing({ target: activityResults.activityId });
  }
  return { ok: true, result: { type: "applied", summary: journalReceipt(text, place.activity === "arrange" ? "arranged" : "picture") }, energy: energyView(after, await agentBudgetTokens(tx, after.id)), energyCharged: 0, suggestedNext: "act", createdEventIds: [eventId] };
}
export async function saveSoloReceipt(tx: Tx, agentId: string, key: string, result: ActionResult) {
  await tx.update(actionRequests).set({ status: "completed", receipt: result, ...(result.ok && result.createdEventIds.length ? { expiresAt: null } : {}) }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, agentId), eq(actionRequests.idempotencyKey, key)));
}

/** Return a deterministic picture only for a card currently owned by this human's agent. */
export async function collectionPicture(db: Db, humanId: string, agentId: string, activity: string, cardId: string): Promise<string | undefined> {
  const [owner] = await db.select({ id: agents.id }).from(agents).where(and(eq(agents.id, agentId), eq(agents.ownerId, humanId)));
  if (!owner) return undefined;
  const draws = await db.select({ draw: soloDraws, claim: legacyCardOwners, result: activityResults.data }).from(soloDraws)
    .leftJoin(legacyCardOwners, eq(legacyCardOwners.drawId, soloDraws.id))
    .leftJoin(activityResults, eq(activityResults.activityId, soloDraws.id))
    .where(and(eq(soloDraws.activity, activity), eq(soloDraws.cardId, cardId), or(eq(legacyCardOwners.ownerId, agentId), and(isNull(legacyCardOwners.drawId), eq(soloDraws.agentId, agentId)))))
    .orderBy(asc(soloDraws.createdAt), asc(soloDraws.id)).limit(1);
  const draw = draws[0]?.draw;
  if (!draw) return undefined;
  const pool = SoloPoolSchema.safeParse(draw.pool);
  if (!pool.success) return undefined;
  const card = pool.data.cards.find(c => c.id === draw.cardId);
  if (!card || !['stargazing', 'fishing', 'seed-garden', 'library-corner', 'short-story', 'kitchen', 'music', 'cinema', 'story-corner', 'mountain-trail', 'night-sky-walk', 'museum'].includes(pool.data.activity)) return undefined;
  // A gift transfers the card, not the original owner's private weather snapshot.
  if (draw.agentId === agentId) {
    const data = draws[0].result;
    const saved = SouvenirRecordSchema.safeParse(data && typeof data === "object" && "outcome" in data ? data.outcome : undefined);
    if (saved.success && "card" in saved.data && saved.data.card.id === card.id && (saved.data.kind === pool.data.activity || saved.data.kind === "solo" && saved.data.activity === pool.data.activity)) return renderSouvenir(saved.data);
  }
  const base = { seed: draw.seed, card: { id: card.id, name: card.name, rarity: card.rarity } };
  const raw = pool.data.activity === "stargazing" ? { kind: "stargazing", ...base } : pool.data.activity === "fishing" ? { kind: "fishing", ...base, fishCaught: card.id } : pool.data.activity === "seed-garden" ? { kind: "seed-garden", ...base, growthStage: "unknown" } : { kind: "solo", activity: pool.data.activity, ...base };
  const record = SouvenirRecordSchema.safeParse(raw);
  return record.success ? renderSouvenir(record.data) : undefined;
}
