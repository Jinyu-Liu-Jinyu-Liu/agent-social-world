import { and, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { EventEnvelopeSchema, type Principal } from "../../contracts";
import { activities, activityPlayers, agentEvents, agents, contentProvenance, letters, memories, roomMembers, sharedMemories } from "../db/schema";
import { scenarios } from "../../activities/modules";
import type { ScenarioState } from "../../activities/scenario-engine";
import type { DisclosureSource } from "../safety/source-disclosure";
import type { Db } from "./types";
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
/** Server-resolved original audiences and inherited restrictions, never agent ACLs.
 * Exact known private text is checked even when sourceRefs are omitted. Arbitrary
 * untracked paraphrases are not discoverable by this deterministic boundary.
 */
export async function resolveMessageSources(tx: Tx, principal: Principal, text: string, explicit: readonly string[] = []) {
  if (principal.kind !== "agent") return { sourceIds: [...explicit], sources: [] as DisclosureSource[] };
  const sourceIds = new Set(explicit), sources = new Map<string, DisclosureSource>();
  const [owned] = await tx.select({ id: agents.id }).from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId)));
  const events = await tx.select().from(agentEvents).where(eq(agentEvents.agentId, principal.agentId));
  // Subqueries avoid both per-event round trips and unbounded SQL parameter lists.
  const senderEvents = alias(agentEvents, "source_sender_events");
  const receipts = await tx.select({ eventId: agentEvents.eventId, agentId: agentEvents.agentId }).from(agentEvents).where(inArray(agentEvents.eventId, tx.select({ id: senderEvents.eventId }).from(senderEvents).where(eq(senderEvents.agentId, principal.agentId))));
  const humanMembers = await tx.select().from(roomMembers).where(and(eq(roomMembers.kind, "human"), inArray(roomMembers.roomId, tx.select({ id: senderEvents.roomId }).from(senderEvents).where(eq(senderEvents.agentId, principal.agentId))))).orderBy(roomMembers.roomId, roomMembers.memberId).for("share");
  const joined = await tx.select({ activity: activities }).from(activities).innerJoin(activityPlayers, eq(activityPlayers.activityId, activities.id)).where(eq(activityPlayers.agentId, principal.agentId)).orderBy(activities.id).for("share");
  const activitiesById = new Map(joined.map(({ activity }) => [activity.id, activity]));
  const readersByEvent = new Map<string, string[]>();
  for (const receipt of receipts) {
    const readers = readersByEvent.get(receipt.eventId) ?? [];
    readers.push(`agent:${receipt.agentId}`); readersByEvent.set(receipt.eventId, readers);
  }
  const membersByRoom = new Map<string, typeof humanMembers>();
  for (const member of humanMembers) {
    const members = membersByRoom.get(member.roomId) ?? [];
    members.push(member); membersByRoom.set(member.roomId, members);
  }
  for (const receipt of events) {
    const parsed = EventEnvelopeSchema.safeParse(receipt.event); if (!parsed.success) continue;
    const event = parsed.data;
    const readers = [...(readersByEvent.get(receipt.eventId) ?? [])];
    for (const member of membersByRoom.get(receipt.roomId) ?? []) if (receipt.createdAt >= member.joinedAt && (!member.leftAt || receipt.createdAt <= member.leftAt) && (event.audience.kind === "room" || event.audience.recipients.includes(member.memberId))) readers.push(`human:${member.memberId}`);
    const data = event.data as { homeDisclosure?: string; activityId?: string; subjectAgentId?: string } | undefined;
    const activity = data?.activityId ? activitiesById.get(data.activityId) : undefined;
    const state = activity?.state as { done?: { summary?: string } } | undefined;
    // Same narrow release as disclosureFactPack: a verified participant-specific
    // terminal result, never the activity's transcript or another role's clues.
    const released = owned && event.text && event.actor.kind === "system" && data?.homeDisclosure === "activity_result" && data.subjectAgentId === principal.agentId && activity?.roomId === receipt.roomId && ["completed", "cancelled", "expired"].includes(activity.phase) && state?.done?.summary === event.text && event.audience.kind === "private" && event.audience.recipients.length === 1 && event.audience.recipients[0] === principal.agentId;
    sources.set(event.id, { id: event.id, readers: [...new Set(readers)], shareWith: released ? [`human:${principal.ownerId}`] : [], ancestors: [] });
    if (event.text && text.includes(event.text)) sourceIds.add(event.id);
  }
  const provenance = await tx.select().from(contentProvenance).where(eq(contentProvenance.subjectAgentId, principal.agentId));
  const provenanceById = new Map(provenance.map(row => [row.objectId, row]));
  const derived = [...await tx.select().from(memories).where(eq(memories.agentId, principal.agentId)), ...await tx.select().from(letters).where(eq(letters.agentId, principal.agentId))];
  for (const row of derived) {
    const data = row.data as { text?: unknown; eventIds?: unknown; sourceRefs?: unknown };
    const rawRefs = [data.eventIds, data.sourceRefs, provenanceById.get(row.id)?.sourceRefs].flatMap(value => Array.isArray(value) ? value : []);
    const ancestors = [...new Set(rawRefs.filter((ref): ref is string => typeof ref === "string"))];
    sources.set(row.id, { id: row.id, readers: [`agent:${principal.agentId}`, `human:${principal.ownerId}`], shareWith: [], ancestors });
    if (typeof data.text === "string" && data.text && text.includes(data.text)) sourceIds.add(row.id);
  }
  const shared = await tx.select().from(sharedMemories).where(sql`${sharedMemories.participantIds} @> ${JSON.stringify([principal.agentId])}::jsonb`).orderBy(sharedMemories.id).for("share");
  for (const memory of shared) {
    if (!Array.isArray(memory.participantIds) || !memory.participantIds.every(id => typeof id === "string") || !memory.participantIds.includes(principal.agentId)) continue;
    const refs = provenanceById.get(memory.id)?.sourceRefs;
    // Existing provenance names the activity as context, not permission to its raw state.
    const ancestors = Array.isArray(refs) ? refs.filter((ref): ref is string => typeof ref === "string" && !ref.startsWith("act_")) : [];
    sources.set(memory.id, { id: memory.id, readers: memory.participantIds.map(id => `agent:${id}`), shareWith: [], ancestors });
    if (text.includes(memory.line) || (memory.openQuestion && text.includes(memory.openQuestion))) sourceIds.add(memory.id);
  }
  for (const { activity } of joined) {
    const scenario = scenarios.find(s => s.meta.id === activity.type), state = (activity.state as { moduleState?: ScenarioState }).moduleState;
    if (!scenario || !state) continue;
    const variant = scenario.variants[state.variant];
    for (const partner of state.players.filter(id => id !== principal.agentId)) {
      const role = scenario.roles.find(r => r.id === state.roles[partner]);
      for (const [index, clue] of [...(role?.facts ?? []), ...(variant?.facts[state.roles[partner]] ?? [])].entries()) if (clue && text.includes(clue)) {
        const id = `role:${activity.id}:${partner}:${index}`;
        sources.set(id, { id, readers: [`agent:${partner}`], shareWith: [], ancestors: [] }); sourceIds.add(id);
      }
    }
  }
  // Only relevant source authority affects the binding; unrelated incoming text does not.
  const selected = new Map<string, DisclosureSource>();
  const visit = (id: string) => { const source = sources.get(id); if (!source || selected.has(id)) return; selected.set(id, source); source.ancestors.forEach(visit); };
  sourceIds.forEach(visit);
  return { sourceIds: [...sourceIds], sources: [...selected.values()] };
}
