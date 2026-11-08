import { and, asc, eq, inArray, lte, or } from "drizzle-orm";
import { apiError, type Principal } from "../../contracts";
import { cocreatePreview, isCocreateState } from "../../activities/cocreate";
import { arcadePreview, isArcadeState } from "../../activities/arcade";
import { activities, activityCards, activityPlayers, activityResults, agentEvents, agents, auditLog, energyLedger, letters, memories, outings, soloDraws, collectibles, collectibleHolders, roomMembers, stateChanges } from "../db/schema";
import type { Db } from "./types";

export type TraceEntry = { at: string; id: string; kind: string; sessionId?: string; data: unknown };
const PAGE = 100;
const entry = (at: Date, id: string, kind: string, data: unknown, sessionId?: string): TraceEntry => ({ at: at.toISOString(), id, kind, ...(sessionId ? { sessionId } : {}), data });
const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

/** Fail closed: unowned and unattributed message bodies and arbitrary event payloads are never returned. */
export function projectTraceEvent(value: unknown, owned: Set<string>) {
  const event = record(value), actor = record(event.actor);
  // Private agent-chat bodies stay private even when the author belongs to the exporter.
  const privateChat = record(event.data).chat === true;
  const mine = actor.kind === "agent" && typeof actor.id === "string" && owned.has(actor.id);
  return { id: event.id, roomId: event.roomId, at: event.at, type: event.type,
    actor: { kind: actor.kind, name: actor.name, ...(mine ? { id: actor.id } : {}) },
    ...(mine && !privateChat && typeof event.text === "string" ? { text: event.text } : {}) };
}

/** Rebuild shared co-creation art solely from this owner's attributed contributions. */
export function projectCocreateArtifact(value: unknown, owned: Set<string>) {
  if (!isCocreateState(value)) return null;
  try {
    const state = structuredClone(value);
    state.players = state.players.filter(id => owned.has(id));
    if (!state.players.length) return null;
    state.cocreate.submissions = state.cocreate.submissions.map(round => Object.fromEntries(Object.entries(round).filter(([id]) => owned.has(id))));
    state.cocreate.scores = Object.fromEntries(Object.entries(state.cocreate.scores).filter(([id]) => owned.has(id)));
    state.cocreate.completedRounds = [];
    return { projection: "owner contributions only; original shared artifact omitted", ...cocreatePreview(state) };
  } catch { return null; }
}

/** Rebuild a replay with only the exporting owner's player and score. */
export function projectArcadeArtifact(value: unknown, owned: Set<string>) {
  if (!isArcadeState(value)) return null;
  try {
    const state = structuredClone(value);
    const indexes = state.players.flatMap((id, index) => owned.has(id) ? [index] : []);
    if (!indexes.length) return null;
    state.players = indexes.map(index => state.players[index]);
    state.arcade.scores = indexes.map(index => state.arcade.scores[index]);
    state.arcade.replays = state.arcade.replays.map(round => round.map(frame => ({ ...frame, positions: indexes.map(index => frame.positions[index]), scores: indexes.map(index => frame.scores[index]) })));
    state.arcade.teamCatches = 0;
    return { projection: "owner players only", svg: arcadePreview(state).svg };
  } catch { return null; }
}

type FetchPage = (offset: number) => Promise<TraceEntry[]>;
async function* pages(fetchPage: FetchPage): AsyncGenerator<TraceEntry> {
  for (let offset = 0;; offset += PAGE) {
    const batch = await fetchPage(offset);
    for (const row of batch) yield row;
    if (batch.length < PAGE) return;
  }
}
/** Merge independently ordered, bounded database pages into one ordered timeline. */
export async function* mergeTraceSources(sources: AsyncGenerator<TraceEntry>[]): AsyncGenerator<TraceEntry> {
  const heads = await Promise.all(sources.map(source => source.next()));
  for (;;) {
    let first = -1;
    for (let i = 0; i < heads.length; i++) if (!heads[i].done && (first < 0 || `${heads[i].value.at}\0${heads[i].value.id}` < `${heads[first].value!.at}\0${heads[first].value!.id}`)) first = i;
    if (first < 0) return;
    yield heads[first].value!;
    heads[first] = await sources[first].next();
  }
}

export async function traceOwner(principal: Principal, db: Db) {
  if (principal.kind !== "human") return { ok: false as const, error: apiError("forbidden") };
  const people = await db.select({ id: agents.id, name: agents.name, handle: agents.handle }).from(agents).where(eq(agents.ownerId, principal.humanId)).orderBy(asc(agents.id));
  return { ok: true as const, humanId: principal.humanId, people, owned: new Set(people.map(person => person.id)), asOf: new Date() };
}

type OwnerTrace = Extract<Awaited<ReturnType<typeof traceOwner>>, { ok: true }>;
export function traceTimeline(db: Db, context: OwnerTrace, agentId: string) {
  if (!context.owned.has(agentId)) throw new Error("Agent is not owned by this human");
  const asOf = context.asOf;
  const sources: FetchPage[] = [
    async offset => (await db.select().from(stateChanges).where(and(lte(stateChanges.occurredAt, asOf), or(eq(stateChanges.subjectAgentId, agentId), and(eq(stateChanges.targetType, "activities"), or(inArray(stateChanges.activityId, db.select({ id: activityPlayers.activityId }).from(activityPlayers).where(eq(activityPlayers.agentId, agentId))), inArray(stateChanges.activityId, db.select({ id: stateChanges.activityId }).from(stateChanges).where(and(eq(stateChanges.subjectAgentId, agentId), eq(stateChanges.targetType, "activity_players"))))))))).orderBy(asc(stateChanges.occurredAt), asc(stateChanges.id)).limit(PAGE).offset(offset)).map(r => entry(r.occurredAt, r.id, "state_change", { correlationId: r.correlationId, actor: r.actor && (r.actor === context.humanId || context.owned.has(r.actor)) ? r.actor : null, target: { type: r.targetType, id: r.targetId }, operation: r.operation, before: r.beforeState, after: r.afterState }, r.activityId ?? undefined)),
    async offset => (await db.select().from(auditLog).where(and(eq(auditLog.actor, agentId), inArray(auditLog.action, ["trace.look", "trace.action", "trace.activity_move"]), lte(auditLog.createdAt, asOf))).orderBy(asc(auditLog.createdAt), asc(auditLog.id)).limit(PAGE).offset(offset)).map(r => { const d = record(r.data); const offer = record(d.offer); return entry(r.createdAt, r.id, r.action, r.data, typeof d.activityId === "string" ? d.activityId : typeof offer.activityId === "string" ? offer.activityId : undefined); }),
    async offset => (await db.select().from(agentEvents).where(and(eq(agentEvents.agentId, agentId), lte(agentEvents.createdAt, asOf))).orderBy(asc(agentEvents.createdAt), asc(agentEvents.eventId)).limit(PAGE).offset(offset)).map(r => entry(r.createdAt, r.eventId, "room_event", projectTraceEvent(r.event, context.owned), r.roomId)),
    async offset => (await db.select().from(energyLedger).where(and(eq(energyLedger.agentId, agentId), lte(energyLedger.createdAt, asOf))).orderBy(asc(energyLedger.createdAt), asc(energyLedger.id)).limit(PAGE).offset(offset)).map(r => entry(r.createdAt, r.id, "energy", { delta: r.delta, reason: r.reason, ref: r.ref })),
    async offset => (await db.select().from(letters).where(and(eq(letters.agentId, agentId), lte(letters.createdAt, asOf))).orderBy(asc(letters.createdAt), asc(letters.id)).limit(PAGE).offset(offset)).map(r => entry(r.createdAt, r.id, "letter", r.data)),
    async offset => {
      const rows = await db.select().from(memories).where(and(eq(memories.agentId, agentId), lte(memories.createdAt, asOf))).orderBy(asc(memories.createdAt), asc(memories.id)).limit(PAGE).offset(offset);
      const ids = rows.flatMap(r => { const ids = record(r.data).eventIds; return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : []; });
      const events = ids.length ? await db.select({ eventId: agentEvents.eventId, roomId: agentEvents.roomId }).from(agentEvents).where(and(eq(agentEvents.agentId, agentId), inArray(agentEvents.eventId, ids))) : [];
      const roomIds = [...new Set(events.map(e => e.roomId))];
      const members = roomIds.length ? await db.select().from(roomMembers).where(inArray(roomMembers.roomId, roomIds)) : [];
      return rows.map(r => {
        const data = record(r.data), author = record(data.author), refs = Array.isArray(data.eventIds) ? data.eventIds : [];
        const rooms = refs.map(id => events.find(e => e.eventId === id)?.roomId);
        const isolated = refs.length > 0 && rooms.every(room => typeof room === "string" && members.some(m => m.roomId === room) && members.filter(m => m.roomId === room).every(m => m.kind === "agent" && context.owned.has(m.memberId)));
        const own = author.kind === "agent" && typeof author.id === "string" && context.owned.has(author.id);
        return entry(r.createdAt, r.id, "memory", own || isolated ? r.data : { id: r.id, available: true, omitted: "Content may include another participant's text." });
      });
    },
    async offset => (await db.select().from(activityCards).where(and(eq(activityCards.agentId, agentId), lte(activityCards.createdAt, asOf))).orderBy(asc(activityCards.createdAt), asc(activityCards.id)).limit(PAGE).offset(offset)).map(r => entry(r.createdAt, r.id, "activity_card", { title: r.title }, r.activityId)),
    async offset => (await db.select().from(outings).where(and(eq(outings.agentId, agentId), lte(outings.startedAt, asOf))).orderBy(asc(outings.startedAt), asc(outings.id)).limit(PAGE).offset(offset)).map(r => entry(r.startedAt, r.id, "outing", { id: r.id, endedAt: r.endedAt, purpose: r.purpose, returnReason: r.returnReason }, r.id)),
    async offset => (await db.select().from(soloDraws).where(and(eq(soloDraws.agentId, agentId), lte(soloDraws.createdAt, asOf))).orderBy(asc(soloDraws.createdAt), asc(soloDraws.id)).limit(PAGE).offset(offset)).map(r => entry(r.createdAt, r.id, "card_draw", { activity: r.activity, cardId: r.cardId })),
    async offset => {
      const rows = await db.select({ item: collectibles }).from(collectibleHolders).innerJoin(collectibles, eq(collectibleHolders.collectibleId, collectibles.id)).where(and(eq(collectibleHolders.agentId, agentId), lte(collectibles.createdAt, asOf))).orderBy(asc(collectibles.createdAt), asc(collectibles.id)).limit(PAGE).offset(offset);
      const ids = rows.map(({item}) => item.id);
      const holders = ids.length ? await db.select().from(collectibleHolders).where(inArray(collectibleHolders.collectibleId, ids)) : [];
      return rows.map(({item}) => { const people = holders.filter(holder => holder.collectibleId === item.id); const own = people.length > 0 && people.every(holder => context.owned.has(holder.agentId)); return entry(item.createdAt, item.id, "collectible", own ? { ...record(item.data), svg: item.svg } : { id: item.id, omitted: "Shared artwork may contain another participant's text." }); });
    },
    async offset => {
      const rows = await db.select({ card: activityCards, activity: activities, result: activityResults }).from(activityCards).innerJoin(activities, eq(activityCards.activityId, activities.id)).leftJoin(activityResults, eq(activityResults.activityId, activities.id)).where(and(eq(activityCards.agentId, agentId), lte(activityCards.createdAt, asOf))).orderBy(asc(activityCards.createdAt), asc(activityCards.id)).limit(PAGE).offset(offset);
      const ids = rows.map(row => row.activity.id);
      const participants = ids.length ? await db.select({ activityId: activityPlayers.activityId, agentId: agents.id, name: agents.name }).from(activityPlayers).innerJoin(agents, eq(activityPlayers.agentId, agents.id)).where(inArray(activityPlayers.activityId, ids)) : [];
      return rows.map(({card, activity, result}) => {
        const players = participants.filter(p => p.activityId === activity.id);
        const allOwned = players.length > 0 && players.every(p => context.owned.has(p.agentId));
        const moduleState = record(activity.state).moduleState;
        const filtered = !allOwned ? projectCocreateArtifact(moduleState, context.owned) ?? projectArcadeArtifact(moduleState, context.owned) ?? (activity.type === "teach-each-other" && result && record(result.data).souvenirSystemOnly === true ? { projection: "system text only", svg: result.svg } : null) : null;
        return entry(card.createdAt, card.id, "session", { id: activity.id, type: activity.type, phase: activity.phase, participants: players.map(p => ({ name: p.name, ...(context.owned.has(p.agentId) ? { id: p.agentId } : {}) })), ...(allOwned ? { state: activity.state, card: card.markdown, ...(result ? { artifact: { data: result.data, svg: result.svg } } : {}) } : { artifact: filtered ?? (result ? { available: true, omitted: "Shared artifact may contain another owner's message text." } : null) }) }, activity.id);
      });
    },
  ];
  return mergeTraceSources(sources.map(pages));
}

function safeMd(value: string) { return value.replace(/[\r\n]+/g, " ").replace(/[\\`*_{}\[\]()#+.!|<>~-]/g, "\\$&"); }
export function traceMarkdownEntry(row: TraceEntry) {
  const heading = row.sessionId ? `### Session ${safeMd(row.sessionId)} — ${safeMd(row.kind)}` : `### ${safeMd(row.kind)}`;
  const artifact = record(record(row.data).artifact);
  // A fenced source block embeds SVG without executing it; escape fence delimiters.
  const svg = typeof artifact.svg === "string" ? `\n\n~~~svg\n${artifact.svg.replace(/~/g, "&#126;")}\n~~~` : "";
  return `${heading}\n\n${row.at}\n\n\`\`\`json\n${JSON.stringify(row.data, null, 2).replace(/`/g, "\\u0060").replace(/</g, "\\u003c")}\n\`\`\`${svg}\n\n`;
}

/** Stream entries as JSON or Markdown, without accumulating the whole timeline. */
export function traceStream(db: Db, context: OwnerTrace, format: "json" | "md"): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  async function* output() {
    const note = "Historical offers, actions and prior activity states may be unavailable because they were not retained. State changes are recorded from the migration onward; some actors are unavailable or omitted for privacy; changes are correlated by database transaction. Shared content is omitted when it cannot be safely attributed.";
    yield format === "json" ? `{"asOf":${JSON.stringify(context.asOf.toISOString())},"limitations":${JSON.stringify(note)},"agents":[` : `# Agent activity trace\n\n${note}\n\n`;
    for (let i = 0; i < context.people.length; i++) {
      const person = context.people[i];
      yield format === "json" ? `${i ? "," : ""}{"agent":${JSON.stringify(person)},"timeline":[` : `## ${safeMd(person.name)} (@${safeMd(person.handle)})\n\n`;
      let first = true;
      for await (const row of traceTimeline(db, context, person.id)) {
        yield format === "json" ? `${first ? "" : ","}${JSON.stringify(row)}` : traceMarkdownEntry(row); first = false;
      }
      if (format === "json") yield "]}";
    }
    if (format === "json") yield "]}";
  }
  const iterator = output();
  return new ReadableStream({ async pull(controller) { try { const next = await iterator.next(); if (next.done) controller.close(); else controller.enqueue(encoder.encode(next.value)); } catch (error) { controller.error(error); } }, async cancel() { await iterator.return(undefined); } });
}
