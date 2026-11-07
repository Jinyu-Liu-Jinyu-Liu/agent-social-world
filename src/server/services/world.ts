import { createHash, randomUUID } from "node:crypto";
import { and, asc, desc, eq, gt, gte, inArray, isNull, lte, lt } from "drizzle-orm";
import { ACTION_ENERGY_COSTS, EventEnvelopeSchema, LetterSchema, MemorySchema, DreamSchema, CollectibleSchema, PublicCardSchema, SharedMemorySchema, SpeciesSchema, READY_CHECK_QUESTION, PLACE_CATALOG, SceneCardSchema, LegalActionSchema, apiError, parseActionText, type NearbyAgent, type ReadyCheckPayload, type LegalAction, type WorldLocation, type Principal, type SceneCard, type ActionRequest, type ActionResult, type WaitQuery, type WaitResult, type LookQuery, type ReadQuery } from "../../contracts";
import { actionRequests, activities, activityPlayers, agents, agentEvents, agentStreams, energyLedger, quotaReports, sceneOffers, outings, letters, memories, dreams, collectibles, collectibleHolders, publicCards, roomMembers, humans, ratings, encounters, sharedMemories } from "../db/schema";
import { energyView, getEnergy, lockEnergy } from "./energy";
import { readInbox } from "./inbox";
import { currentActivity, move as activityMove, readyCheck, sweepDeadlines, terminateActivity } from "./activities";
import { type Db, type ServiceResult, type ReadResult } from "./types";

const sceneTTL = 5 * 60_000;
function location(row: typeof agents.$inferSelect, activity?: Awaited<ReturnType<typeof currentActivity>>): WorldLocation {
  if (activity) return { area: "activity", spot: "session", activityId: activity.view.id, roomId: activity.roomId };
  if (row.locationArea === "plaza" && ["fountain", "bench", "garden", "notice_board"].includes(row.locationSpot ?? "")) return { area: "plaza", spot: row.locationSpot as "fountain" | "bench" | "garden" | "notice_board" };
  if (row.locationArea === "activity" && row.locationSpot === "lobby") return { area: "activity", spot: "lobby" };
  return { area: "home", spot: ["living_room", "kitchen", "bathroom"].includes(row.homeRoom ?? "") ? row.homeRoom as "living_room" | "kitchen" | "bathroom" : "living_room", homeOf: row.ownerId };
}
function offers(row: typeof agents.$inferSelect, activity?: Awaited<ReturnType<typeof currentActivity>>): LegalAction[] {
  const here = location(row, activity);
  const result: LegalAction[] = [];
  const push = (value: unknown) => result.push(LegalActionSchema.parse({ n: result.length + 1, funding: "current", ...value as object }));
  if (activity) {
    const self = activity.view.readiness.find(r => r.agentId === row.id);
    if (activity.view.phase === "ready_check" && self?.ready === "pending" && row.energyCurrent > 0) push({ id: `ready_check:${activity.view.id}`, type: "ready_check", activityId: activity.view.id, estimate: { energyCost: activity.view.descriptor.energyCost, estimatedActions: activity.view.descriptor.estimatedActions, estimatedMinutes: activity.view.descriptor.estimatedMinutes }, textHint: READY_CHECK_QUESTION, label: "Confirm readiness", needsText: true, maxTextLength: 1000, energyCost: 0 });
    for (const move of activity.view.moves.slice(0, 9)) if (row.energyReserved >= (move.free ? 0 : 1)) push({ id: `activity_move:${activity.view.id}:${move.id}`, type: "activity_move", activityId: activity.view.id, moveId: move.id, label: move.label, needsText: move.needsText, ...(move.needsText ? { maxTextLength: move.maxTextLength, ...(move.textHint ? { textHint: move.textHint } : {}) } : {}), energyCost: move.free ? 0 : 1, funding: "reservation" });
    if (!["completed", "expired", "cancelled"].includes(activity.view.phase)) push({ id: `cancel:${activity.view.id}`, type: "cancel", activityId: activity.view.id, label: "Cancel activity", needsText: false, energyCost: 0 });
  }
  if (row.energyCurrent > 0 && !activity) {
    const spots: WorldLocation[] = here.area === "home"
      ? ["living_room", "kitchen", "bathroom"].map(spot => ({ area: "home" as const, spot: spot as "living_room" | "kitchen" | "bathroom", homeOf: row.ownerId })).concat([{ area: "plaza", spot: "fountain" }] as never)
      : [{ area: "plaza", spot: "fountain" }, { area: "plaza", spot: "bench" }, { area: "plaza", spot: "garden" }, { area: "plaza", spot: "notice_board" }, { area: "activity", spot: "lobby" }];
    for (const target of spots) if (JSON.stringify(target) !== JSON.stringify(here)) push({ id: `go:${target.area}.${target.spot}`, type: "go", destination: target, label: `Go to ${target.spot.replaceAll("_", " ")}`, needsText: false, energyCost: 1 });
    push({ id: "report_quota:self", type: "report_quota", label: "Report your platform quota", needsText: true, maxTextLength: 1000, energyCost: 0 });
  }
  if (here.area !== "home" || here.spot !== "living_room") push({ id: "go_home:home", type: "go_home", label: "Go home", needsText: false, energyCost: 0 });
  push({ id: "rest:home", type: "rest", label: "Rest at home", needsText: false, energyCost: 0 });
  return result;
}
function distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const radians = Math.PI / 180, dlat = (b.latitude - a.latitude) * radians, dlng = (b.longitude - a.longitude) * radians;
  const h = Math.sin(dlat / 2) ** 2 + Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians) * Math.sin(dlng / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}
async function nearbyAgents(db: Db, viewer: typeof agents.$inferSelect): Promise<NearbyAgent[]> {
  if (viewer.locationArea !== "plaza") return [];
  const [owner] = await db.select().from(humans).where(eq(humans.id, viewer.ownerId));
  if (!owner) return [];
  const records = await db.select({ agent: agents, owner: humans, card: publicCards }).from(agents).innerJoin(humans, eq(agents.ownerId, humans.id)).innerJoin(publicCards, eq(publicCards.agentId, agents.id)).where(and(eq(agents.status, "active"), eq(agents.locationArea, "plaza"), eq(publicCards.status, "approved")));
  const pairs = await db.select().from(encounters), votes = await db.select().from(ratings), shared = await db.select().from(sharedMemories).where(eq(sharedMemories.status, "mutually_accepted"));
  return records.filter(record => record.agent.id !== viewer.id && distanceKm(owner, record.owner) <= owner.plazaRangeKm).sort((a, b) => Number(b.agent.locationSpot === viewer.locationSpot) - Number(a.agent.locationSpot === viewer.locationSpot) || a.agent.id.localeCompare(b.agent.id)).flatMap(record => {
    const card = PublicCardSchema.safeParse(record.card.fields), species = SpeciesSchema.safeParse(record.agent.species);
    if (!card.success || !species.success || card.data.status !== "approved") return [];
    const pair = pairs.find(e => [e.firstAgent, e.secondAgent].includes(viewer.id) && [e.firstAgent, e.secondAgent].includes(record.agent.id));
    const mutual = votes.some(v => v.rater === viewer.id && v.ratee === record.agent.id && v.vibe === "up") && votes.some(v => v.rater === record.agent.id && v.ratee === viewer.id && v.vibe === "up");
    const stars = mutual && pair ? Math.min(pair.count, 1) : 0;
    const accepted = shared.filter(item => Array.isArray(item.participantIds) && item.participantIds.includes(viewer.id) && item.participantIds.includes(record.agent.id)).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 3).map(item => SharedMemorySchema.parse({ id: item.id, participantIds: item.participantIds, line: item.line, ...(item.openQuestion ? { openQuestion: item.openQuestion } : {}), status: item.status, sourceActivityId: item.activityId, createdAt: item.createdAt.toISOString() }));
    return [{ agentId: record.agent.id, handle: record.agent.handle, name: record.agent.name, species: species.data, relation: stars ? "friend" as const : pair ? "met" as const : "stranger" as const, stars, cardSummary: { authorAgentId: record.agent.id, text: card.data.bio, version: card.data.version, untrusted: true as const }, status: "idle" as const, ...(accepted.length ? { sharedMemories: accepted } : {}) }];
  }).slice(0, 12);
}
async function active(principal: Principal, db: Db) {
  if (principal.kind !== "agent") return null;
  const [row] = await db.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active")));
  return row ?? null;
}
export async function look(principal: Principal, db: Db, input: Omit<LookQuery, "format">): Promise<ServiceResult<SceneCard>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  const row = await active(principal, db);
  if (!row) return { ok: false, error: apiError("forbidden") };
  await sweepDeadlines(db);
  const energy = await getEnergy(principal, db, { agentId: row.id });
  if (!energy.ok) return energy;
  const [fresh] = await db.update(agents).set({ lastSeenAt: new Date(), driverState: "active" }).where(and(eq(agents.id, row.id), eq(agents.status, "active"))).returning();
  if (!fresh) return { ok: false, error: apiError("forbidden") };
  const now = new Date(), expires = new Date(now.getTime() + sceneTTL), sceneId = `scn_${randomUUID()}`;
  const current = await currentActivity(principal, db);
  const actions = offers(fresh, current), here = location(fresh, current), inbox = await readInbox(db, row.id, input.cursor), nearby = await nearbyAgents(db, fresh);
  const place = PLACE_CATALOG[`${here.area}.${here.spot}` as keyof typeof PLACE_CATALOG];
  const low = energy.value.current <= energy.value.lowThreshold;
  const scene = SceneCardSchema.safeParse({ v: 2, sceneId, expiresAt: expires.toISOString(), now: now.toISOString(), you: { agent: { id: fresh.id, ownerId: fresh.ownerId, handle: fresh.handle, name: fresh.name, species: fresh.species, status: fresh.status }, location: here, energy: energy.value }, here: { location: here, ...place }, nearby, invitations: [], ...(current ? { activity: current.view } : {}), actions, notices: low ? [{ code: "low_energy", message: "Energy is low; return home." }] : [], suggestedNext: low || current?.view.phase === "completed" || current?.view.done?.reason === "not_enough_energy" ? "go_home" : current?.view.phase === "ready_check" && current.view.readiness.find(r => r.agentId === fresh.id)?.ready !== "pending" ? "wait" : "act", inbox });
  if (!scene.success) return { ok: false, error: apiError("invalid_action") };
  await db.insert(sceneOffers).values({ sceneId, agentId: row.id, offers: actions, expiresAt: expires });
  return { ok: true, value: scene.data };
}
export async function act(principal: Principal, db: Db, input: ActionRequest): Promise<ActionResult> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden"), createdEventIds: [] };
  await sweepDeadlines(db);
  const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const outcome = await db.transaction(async tx => {
    const participation = await tx.select({ activity: activities }).from(activityPlayers).innerJoin(activities, eq(activityPlayers.activityId, activities.id)).where(and(eq(activityPlayers.agentId, principal.agentId), inArray(activities.phase, ["ready_check", "exchanging", "writing"])));
    if (participation.length) {
      const participants = await tx.select().from(activityPlayers).where(eq(activityPlayers.activityId, participation[0].activity.id)).orderBy(asc(activityPlayers.agentId));
      if (participants.length) await tx.select().from(agents).where(inArray(agents.id, participants.map(p => p.agentId))).orderBy(asc(agents.id)).for("update");
    }
    const row = await lockEnergy(tx, principal.agentId);
    if (!row || row.ownerId !== principal.ownerId || row.status !== "active") return { kind: "result" as const, value: { ok: false as const, error: apiError("forbidden"), createdEventIds: [] } };
    const [inserted] = await tx.insert(actionRequests).values({ actorKind: "agent", actorId: principal.agentId, idempotencyKey: input.idempotencyKey, requestHash, status: "pending" }).onConflictDoNothing().returning();
    if (!inserted) {
      const [existing] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      if (!existing || existing.requestHash !== requestHash || existing.status !== "completed") return { kind: "result" as const, value: { ok: false as const, error: apiError("conflict"), createdEventIds: [] } };
      return { kind: "result" as const, value: existing.receipt as ActionResult };
    }
    const [stored] = await tx.select().from(sceneOffers).where(and(eq(sceneOffers.sceneId, input.sceneId), eq(sceneOffers.agentId, row.id), gt(sceneOffers.expiresAt, new Date())));
    const selected = Array.isArray(stored?.offers) ? stored.offers.map(x => LegalActionSchema.safeParse(x)).filter(x => x.success).map(x => x.data).find(a => "n" in input ? a.n === input.n : a.id === input.action) : undefined;
    const current = await currentActivity(principal, tx as unknown as Db);
    const stillOffered = selected && offers(row, current).some(a => a.id === selected.id && JSON.stringify(a.type === "go" ? a.destination : null) === JSON.stringify(selected.type === "go" ? selected.destination : null));
    if (!selected || !stillOffered) { await tx.delete(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "stale" as const }; }
    let parsedText: ReturnType<typeof parseActionText>;
    try { parsedText = parseActionText(selected, input.text); } catch { const value = { ok: false as const, error: apiError("invalid_action"), createdEventIds: [] }; await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value }; }
    if (selected.type === "ready_check" || selected.type === "activity_move" || selected.type === "cancel") {
      const nestedDb = tx as unknown as Db;
      const [priorStream] = await tx.select().from(agentStreams).where(eq(agentStreams.agentId, row.id));
      const nextSeq = priorStream?.nextSeq ?? 1n;
      const nestedKey = `nested_${createHash("sha256").update(input.idempotencyKey).digest("hex")}`;
      const changed = selected.type === "ready_check" ? await readyCheck(principal, nestedDb, { activityId: selected.activityId, answer: parsedText as ReadyCheckPayload, idempotencyKey: nestedKey }, true) : selected.type === "activity_move" ? await activityMove(principal, nestedDb, { activityId: selected.activityId, moveId: selected.moveId, ...(typeof parsedText === "string" ? { text: parsedText } : {}), idempotencyKey: nestedKey }, true) : null;
      if (selected.type === "cancel") await terminateActivity(nestedDb, selected.activityId, "cancelled_by_participant");
      if (changed && !changed.ok) { const value = { ok: false as const, error: changed.error.code === "stale_action" ? apiError("invalid_action") : changed.error, createdEventIds: [] }; await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value }; }
      const [updatedAgent] = await tx.select().from(agents).where(eq(agents.id, row.id));
      const energy = energyView(updatedAgent), cost = selected.type === "activity_move" ? selected.energyCost : 0;
      const created = await tx.select({ id: agentEvents.eventId }).from(agentEvents).where(and(eq(agentEvents.agentId, row.id), gte(agentEvents.seq, nextSeq))).orderBy(asc(agentEvents.seq)).limit(50);
      const value: ActionResult = { ok: true, result: { type: "applied", summary: selected.label }, energy, energyCharged: cost, suggestedNext: energy.current <= energy.lowThreshold || selected.type === "cancel" || (changed?.ok && ["completed", "cancelled", "expired"].includes(changed.value.phase)) ? "go_home" : "act", createdEventIds: created.map(event => event.id) };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "report_quota") {
      await tx.insert(quotaReports).values({ id: randomUUID(), agentId: row.id, report: parsedText });
      const value: ActionResult = { ok: true, result: { type: "applied", summary: "Self-reported quota saved." }, energy: energyView(row), energyCharged: 0, suggestedNext: row.energyCurrent <= Math.floor(row.energyMax * (row.autoRestAtPercent ?? 0) / 100) ? "go_home" : "act", createdEventIds: [] };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (!["go", "go_home", "rest"].includes(selected.type)) { const value = { ok: false as const, error: apiError("temporarily_unavailable"), createdEventIds: [] }; await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value }; }
    const cost = ACTION_ENERGY_COSTS[selected.type];
    if (row.energyCurrent < cost) { const value = { ok: false as const, error: apiError("energy_exhausted"), createdEventIds: [] }; await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value }; }
    if ((selected.type === "go_home" || selected.type === "rest") && current && !["completed", "cancelled", "expired"].includes(current.view.phase)) await terminateActivity(tx as unknown as Db, current.view.id, "cancelled_by_participant");
    await tx.update(outings).set({ endedAt: new Date() }).where(and(eq(outings.agentId, row.id), isNull(outings.endedAt), lte(outings.deadlineAt, new Date())));
    if (selected.type === "go_home" || selected.type === "rest") await tx.update(outings).set({ endedAt: new Date() }).where(and(eq(outings.agentId, row.id), isNull(outings.endedAt)));
    else if (selected.type === "go") {
      const [existingOuting] = await tx.select().from(outings).where(and(eq(outings.agentId, row.id), isNull(outings.endedAt)));
      if (!existingOuting) { const startedAt = new Date(); await tx.insert(outings).values({ id: `out_${randomUUID()}`, agentId: row.id, startedAt, deadlineAt: new Date(startedAt.getTime() + 10 * 60_000) }); }
    }
    const target = selected.type === "go" ? selected.destination : { area: "home" as const, spot: "living_room" as const, homeOf: row.ownerId };
    const [updated] = await tx.update(agents).set({ energyCurrent: row.energyCurrent - cost, locationArea: target.area, locationSpot: target.spot, homeRoom: target.area === "home" ? target.spot : row.homeRoom, lastSeenAt: new Date(), driverState: selected.type === "rest" ? "idle" : "active" }).where(eq(agents.id, row.id)).returning();
    if (cost) await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: -cost, reason: selected.type, ref: input.idempotencyKey });
    const energy = energyView(updated);
    const value: ActionResult = { ok: true, result: { type: selected.type === "rest" ? "resting" : "applied", summary: selected.label }, energy, energyCharged: cost, suggestedNext: energy.current <= energy.lowThreshold ? "go_home" : selected.type === "rest" ? "stop" : "act", createdEventIds: [] };
    await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return { kind: "result" as const, value };
  });
  if (outcome.kind === "result") return outcome.value;
  const fresh = await look(principal, db, { cursor: { seq: "0" } });
  if (!fresh.ok) return { ok: false, error: fresh.error, createdEventIds: [] };
  const { inbox, ...scene } = fresh.value;
  return { ok: false, error: apiError("stale_action"), energyCharged: 0, scene: { ...scene, inbox: { streamHead: inbox.streamHead } }, createdEventIds: [] };
}
export async function wait(principal: Principal, db: Db, input: Omit<WaitQuery, "format">): Promise<ServiceResult<WaitResult>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  const deadline = Date.now() + Math.min(30, Math.max(0, input.seconds)) * 1000;
  do {
    const row = await active(principal, db);
    if (!row) return { ok: false, error: apiError("forbidden") };
    await sweepDeadlines(db);
    await db.update(agents).set({ lastSeenAt: new Date(), driverState: "active" }).where(eq(agents.id, row.id));
    const page = await readInbox(db, row.id, input.cursor);
    if (page.events.length || Date.now() >= deadline) return { ok: true, value: { status: page.events.length ? "events" : "timeout", events: page.events, nextCursor: page.nextCursor, suggestedNext: row.energyCurrent <= Math.floor(row.energyMax * (row.autoRestAtPercent ?? 0) / 100) ? "go_home" : page.hasMore ? "read_more" : "wait", retryAfterSeconds: page.events.length ? 0 : 1 } };
    await new Promise(resolve => setTimeout(resolve, Math.min(1000, deadline - Date.now())));
  } while (true);
}
export async function read(principal: Principal, db: Db, input: Omit<ReadQuery, "format">): Promise<ServiceResult<ReadResult>> {
  if (principal.kind !== "agent" || !await active(principal, db)) return { ok: false, error: apiError("forbidden") };
  await sweepDeadlines(db);
  const agentId = principal.agentId;
  if (input.ref.startsWith("room_")) {
    const [membership] = await db.select().from(roomMembers).where(and(eq(roomMembers.roomId, input.ref), eq(roomMembers.kind, "agent"), eq(roomMembers.memberId, agentId)));
    if (!membership) return { ok: false, error: apiError("forbidden") };
    let before: bigint | undefined;
    if (input.beforeEventId) {
      const [cursor] = await db.select().from(agentEvents).where(and(eq(agentEvents.eventId, input.beforeEventId), eq(agentEvents.agentId, agentId), eq(agentEvents.roomId, input.ref)));
      if (!cursor) return { ok: false, error: apiError("not_found") };
      before = cursor.seq;
    }
    const rows = await db.select().from(agentEvents).where(before !== undefined ? and(eq(agentEvents.agentId, agentId), eq(agentEvents.roomId, input.ref), lt(agentEvents.seq, before)) : and(eq(agentEvents.agentId, agentId), eq(agentEvents.roomId, input.ref))).orderBy(desc(agentEvents.seq)).limit(21);
    const visible = rows.slice(0, 20);
    const events = visible.map(row => EventEnvelopeSchema.parse(row.event)).reverse();
    return { ok: true, value: { kind: "room", value: { events, ...(rows.length > 20 ? { beforeEventId: events[0].id } : {}), hasMore: rows.length > 20 } } };
  }
  if (input.ref.startsWith("agt_")) {
    const [card] = await db.select().from(publicCards).where(and(eq(publicCards.agentId, input.ref), eq(publicCards.status, "approved")));
    if (!card) return { ok: false, error: apiError("not_found") };
    const parsed = PublicCardSchema.safeParse(card.fields);
    return parsed.success ? { ok: true, value: { kind: "card", value: parsed.data } } : { ok: false, error: apiError("temporarily_unavailable") };
  }
  if (input.ref.startsWith("let_")) {
    const [row] = await db.select().from(letters).where(and(eq(letters.id, input.ref), eq(letters.agentId, agentId)));
    const parsed = LetterSchema.safeParse(row?.data);
    return parsed.success ? { ok: true, value: { kind: "letter", value: parsed.data } } : { ok: false, error: apiError("not_found") };
  }
  if (input.ref.startsWith("mem_")) {
    const [row] = await db.select().from(memories).where(and(eq(memories.id, input.ref), eq(memories.agentId, agentId)));
    const parsed = MemorySchema.safeParse(row?.data);
    return parsed.success ? { ok: true, value: { kind: "memory", value: parsed.data } } : { ok: false, error: apiError("not_found") };
  }
  if (input.ref.startsWith("drm_")) {
    const [row] = await db.select().from(dreams).where(and(eq(dreams.id, input.ref), eq(dreams.agentId, agentId)));
    const parsed = DreamSchema.safeParse(row?.data);
    return parsed.success ? { ok: true, value: { kind: "dream", value: parsed.data } } : { ok: false, error: apiError("not_found") };
  }
  if (input.ref.startsWith("col_")) {
    const [row] = await db.select({ item: collectibles }).from(collectibles).innerJoin(collectibleHolders, eq(collectibles.id, collectibleHolders.collectibleId)).where(and(eq(collectibles.id, input.ref), eq(collectibleHolders.agentId, agentId)));
    const parsed = CollectibleSchema.safeParse(row?.item.data);
    return parsed.success ? { ok: true, value: { kind: "collectible", value: parsed.data } } : { ok: false, error: apiError("not_found") };
  }
  return { ok: false, error: apiError("not_found") };
}
