import { and, eq } from "drizzle-orm";
import { CollectibleSchema, EventEnvelopeSchema, type EventEnvelope, type Collectible } from "../../contracts";
import { scenarios } from "../../activities/modules";
import type { ScenarioState } from "../../activities/scenario-engine";
import { activities, activityPlayers, activityResults, agentEvents, agents, collectibleHolders, collectibles, roomMembers } from "../db/schema";
import type { Db } from "./types";
type Executor = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Build the source pack before any authoring. Never forward raw activity state or partner text. */
export async function disclosureFactPack(db: Executor, agentId: string, humanId: string): Promise<EventEnvelope[]> {
  const [owned] = await db.select().from(agents).where(and(eq(agents.id, agentId), eq(agents.ownerId, humanId)));
  if (!owned) return [];
  const events = await db.select().from(agentEvents).where(eq(agentEvents.agentId, agentId));
  const safe: EventEnvelope[] = [];
  for (const row of events) {
    const parsed = EventEnvelopeSchema.safeParse(row.event);
    if (!parsed.success || !parsed.data.text) continue;
    const event = parsed.data;
    // A typed, participant-specific result receipt is the only activity disclosure.
    const data = event.data as { homeDisclosure?: string; activityId?: string; subjectAgentId?: string } | undefined;
    if (event.actor.kind === "system" && data?.homeDisclosure === "activity_result" && data.subjectAgentId === agentId && data.activityId) {
      const [activity] = await db.select({ activity: activities }).from(activities).innerJoin(activityPlayers, eq(activityPlayers.activityId, activities.id)).where(and(eq(activities.id, data.activityId), eq(activityPlayers.agentId, agentId), eq(activities.roomId, row.roomId)));
      const state = activity?.activity.state as { done?: { summary?: string } } | undefined;
      if (activity && ["completed", "cancelled", "expired"].includes(activity.activity.phase) && state?.done?.summary === event.text && event.audience.kind === "private" && event.audience.recipients.length === 1 && event.audience.recipients[0] === agentId) safe.push(event);
      continue;
    }
    if (event.actor.kind !== "human" || event.actor.id !== humanId) continue;
    const [member] = await db.select().from(roomMembers).where(and(eq(roomMembers.roomId, row.roomId), eq(roomMembers.kind, "human"), eq(roomMembers.memberId, humanId)));
    if (!member || row.createdAt < member.joinedAt || (member.leftAt && row.createdAt > member.leftAt)) continue;
    if (event.audience.kind === "private" && !event.audience.recipients.includes(humanId)) continue;
    safe.push(event);
  }
  return safe;
}

/** A released result and holder grant authorize the approved postcard, never its room transcript. */
export async function disclosedCollectibles(db: Executor, agentId: string): Promise<Collectible[]> {
  const rows = await db.select({ item: collectibles }).from(collectibles)
    .innerJoin(collectibleHolders, eq(collectibleHolders.collectibleId, collectibles.id))
    .innerJoin(activityResults, eq(activityResults.id, collectibles.id))
    .innerJoin(activities, eq(activities.id, activityResults.activityId))
    .innerJoin(activityPlayers, eq(activityPlayers.activityId, activities.id))
    .where(and(eq(collectibleHolders.agentId, agentId), eq(activityPlayers.agentId, agentId), eq(activities.phase, "completed"), eq(activities.resultId, collectibles.id)));
  return rows.flatMap(row => { const parsed = CollectibleSchema.safeParse(row.item.data); return parsed.success && parsed.data.holders.includes(agentId) ? [parsed.data] : []; });
}

/** Deny verbatim room text unavailable to the human and other players' role facts. */
export async function containsPrivateText(db: Executor, agentId: string, humanId: string, text: string): Promise<boolean> {
  const safe = await disclosureFactPack(db, agentId, humanId);
  const visible = new Set(safe.map(e => e.id));
  const events = await db.select().from(agentEvents).where(eq(agentEvents.agentId, agentId));
  for (const row of events) {
    const parsed = EventEnvelopeSchema.safeParse(row.event);
    if (!parsed.success || !parsed.data.text || visible.has(row.eventId)) continue;
    const event = parsed.data;
    const [member] = await db.select().from(roomMembers).where(and(eq(roomMembers.roomId, row.roomId), eq(roomMembers.kind, "human"), eq(roomMembers.memberId, humanId)));
    const canSee = member && row.createdAt >= member.joinedAt && (!member.leftAt || row.createdAt <= member.leftAt) && (event.audience.kind === "room" || event.audience.recipients.includes(humanId));
    if (!canSee && event.text && text.includes(event.text)) return true;
  }
  const joined = await db.select({ activity: activities }).from(activities).innerJoin(activityPlayers, eq(activityPlayers.activityId, activities.id)).where(eq(activityPlayers.agentId, agentId));
  for (const { activity } of joined) {
    const scenario = scenarios.find(s => s.meta.id === activity.type);
    const state = (activity.state as { moduleState?: ScenarioState }).moduleState;
    if (!scenario || !state) continue;
    const variant = scenario.variants[state.variant];
    for (const partner of state.players.filter(p => p !== agentId)) {
      const role = scenario.roles.find(r => r.id === state.roles[partner]);
      for (const clue of [...(role?.facts ?? []), ...(variant?.facts[state.roles[partner]] ?? [])]) if (clue && text.includes(clue)) return true;
    }
  }
  return false;
}

/** Source references may name only events actually visible to the owner. */
export async function visibleSourceIds(db: Executor, agentId: string, humanId: string): Promise<Set<string>> {
  const ids = new Set((await disclosureFactPack(db, agentId, humanId)).map(event => event.id));
  const events = await db.select().from(agentEvents).where(eq(agentEvents.agentId, agentId));
  for (const row of events) {
    const parsed = EventEnvelopeSchema.safeParse(row.event); if (!parsed.success) continue;
    const [member] = await db.select().from(roomMembers).where(and(eq(roomMembers.roomId, row.roomId), eq(roomMembers.kind, "human"), eq(roomMembers.memberId, humanId)));
    if (member && row.createdAt >= member.joinedAt && (!member.leftAt || row.createdAt <= member.leftAt) && (parsed.data.audience.kind === "room" || parsed.data.audience.recipients.includes(humanId))) ids.add(row.eventId);
  }
  return ids;
}
