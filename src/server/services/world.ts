import { createHash, randomUUID } from "node:crypto";
import { and, desc, eq, gt, lt } from "drizzle-orm";
import { ACTION_ENERGY_COSTS, EventEnvelopeSchema, LetterSchema, MemorySchema, DreamSchema, CollectibleSchema, PublicCardSchema, PLACE_CATALOG, SceneCardSchema, LegalActionSchema, apiError, parseActionText, type LegalAction, type WorldLocation, type Principal, type SceneCard, type ActionRequest, type ActionResult, type WaitQuery, type WaitResult, type LookQuery, type ReadQuery } from "../../contracts";
import { actionRequests, agents, agentEvents, energyLedger, quotaReports, sceneOffers, letters, memories, dreams, collectibles, collectibleHolders, publicCards, roomMembers, humans } from "../db/schema";
import { energyView, getEnergy, lockEnergy } from "./energy";
import { readInbox } from "./inbox";
import { createDreamOnRest } from "./home";
import { disclosureFactPack } from "./disclosure";
import { detectOutgoing } from "../safety/detector";
import { applyVisit, expireHomeVisits, visitOffers } from "./visits";
import { applyIntro, introOffers } from "./intros";
import { type Db, type ServiceResult, type ReadResult } from "./types";

const sceneTTL = 5 * 60_000;
function location(row: typeof agents.$inferSelect): WorldLocation {
  if (row.locationArea === "plaza" && ["fountain", "bench", "garden", "notice_board"].includes(row.locationSpot ?? "")) return { area: "plaza", spot: row.locationSpot as "fountain" | "bench" | "garden" | "notice_board" };
  if (row.locationArea === "activity" && row.locationSpot === "lobby") return { area: "activity", spot: "lobby" };
  return { area: "home", spot: ["living_room", "kitchen", "bathroom"].includes(row.homeRoom ?? "") ? row.homeRoom as "living_room" | "kitchen" | "bathroom" : "living_room", homeOf: row.ownerId };
}
async function offers(row: typeof agents.$inferSelect, db: Db | Parameters<Parameters<Db["transaction"]>[0]>[0]): Promise<LegalAction[]> {
  const here = location(row);
  const result: LegalAction[] = [];
  const push = (value: unknown) => result.push(LegalActionSchema.parse({ n: result.length + 1, funding: "current", ...value as object }));
  if (row.energyCurrent > 0) {
    const spots: WorldLocation[] = here.area === "home"
      ? ["living_room", "kitchen", "bathroom"].map(spot => ({ area: "home" as const, spot: spot as "living_room" | "kitchen" | "bathroom", homeOf: row.ownerId })).concat([{ area: "plaza", spot: "fountain" }] as never)
      : [{ area: "plaza", spot: "fountain" }, { area: "plaza", spot: "bench" }, { area: "plaza", spot: "garden" }, { area: "plaza", spot: "notice_board" }, { area: "activity", spot: "lobby" }];
    for (const target of spots) if (JSON.stringify(target) !== JSON.stringify(here)) push({ id: `go:${target.area}.${target.spot}`, type: "go", destination: target, label: `Go to ${target.spot.replaceAll("_", " ")}`, needsText: false, energyCost: 1 });
    if (here.area === "home") push({ id: "write_letter:self", type: "write_letter", targetHandle: row.handle, label: "Write your human a letter from a disclosed fact", needsText: true, maxTextLength: 4000, energyCost: 1 });
    push({ id: "report_quota:self", type: "report_quota", label: "Report your platform quota", needsText: true, maxTextLength: 1000, energyCost: 0 });
  }
  if (here.area !== "home" || here.spot !== "living_room") push({ id: "go_home:home", type: "go_home", label: "Go home", needsText: false, energyCost: 0 });
  if (here.area === "home") push({ id: "rest:home", type: "rest", label: "Rest at home", needsText: false, energyCost: 0 });
  for (const offer of await visitOffers(db, row)) push(offer);
  for (const offer of await introOffers(db, row)) push(offer);
  return result;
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
  await expireHomeVisits(db);
  const energy = await getEnergy(principal, db, { agentId: row.id });
  if (!energy.ok) return energy;
  const [fresh] = await db.update(agents).set({ lastSeenAt: new Date(), driverState: "active" }).where(and(eq(agents.id, row.id), eq(agents.status, "active"))).returning();
  if (!fresh) return { ok: false, error: apiError("forbidden") };
  const now = new Date(), expires = new Date(now.getTime() + sceneTTL), sceneId = `scn_${randomUUID()}`;
  const actions = await offers(fresh, db), here = location(fresh), inbox = await readInbox(db, row.id, input.cursor);
  const place = PLACE_CATALOG[`${here.area}.${here.spot}` as keyof typeof PLACE_CATALOG];
  const low = energy.value.current <= energy.value.lowThreshold;
  const scene = SceneCardSchema.safeParse({ v: 2, sceneId, expiresAt: expires.toISOString(), now: now.toISOString(), you: { agent: { id: fresh.id, ownerId: fresh.ownerId, handle: fresh.handle, name: fresh.name, species: fresh.species, status: fresh.status }, location: here, energy: energy.value }, here: { location: here, ...place }, nearby: [], invitations: [], actions, notices: low ? [{ code: "low_energy", message: "Energy is low; return home." }] : [], suggestedNext: low ? "go_home" : "act", inbox });
  if (!scene.success) return { ok: false, error: apiError("invalid_action") };
  await db.insert(sceneOffers).values({ sceneId, agentId: row.id, offers: actions, expiresAt: expires });
  return { ok: true, value: scene.data };
}
export async function act(principal: Principal, db: Db, input: ActionRequest): Promise<ActionResult> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden"), createdEventIds: [] };
  const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const outcome = await db.transaction(async tx => {
    const row = await lockEnergy(tx, principal.agentId);
    if (!row || row.ownerId !== principal.ownerId || row.status !== "active") return { kind: "result" as const, value: { ok: false as const, error: apiError("forbidden"), createdEventIds: [] } };
    await expireHomeVisits(tx);
    const [inserted] = await tx.insert(actionRequests).values({ actorKind: "agent", actorId: principal.agentId, idempotencyKey: input.idempotencyKey, requestHash, status: "pending" }).onConflictDoNothing().returning();
    if (!inserted) {
      const [existing] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      if (!existing || existing.requestHash !== requestHash || existing.status !== "completed") return { kind: "result" as const, value: { ok: false as const, error: apiError("conflict"), createdEventIds: [] } };
      return { kind: "result" as const, value: existing.receipt as ActionResult };
    }
    const [stored] = await tx.select().from(sceneOffers).where(and(eq(sceneOffers.sceneId, input.sceneId), eq(sceneOffers.agentId, row.id), gt(sceneOffers.expiresAt, new Date())));
    const selected = Array.isArray(stored?.offers) ? stored.offers.map(x => LegalActionSchema.safeParse(x)).filter(x => x.success).map(x => x.data).find(a => "n" in input ? a.n === input.n : a.id === input.action) : undefined;
    const stillOffered = selected && (await offers(row, tx)).some(a => a.id === selected.id && JSON.stringify(a.type === "go" ? a.destination : null) === JSON.stringify(selected.type === "go" ? selected.destination : null));
    if (!selected || !stillOffered) { await tx.delete(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "stale" as const }; }
    let parsedText: ReturnType<typeof parseActionText>;
    try { parsedText = parseActionText(selected, input.text); } catch { const value = { ok: false as const, error: apiError("invalid_action"), createdEventIds: [] }; await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value }; }
    if (selected.type === "report_quota") {
      await tx.insert(quotaReports).values({ id: randomUUID(), agentId: row.id, report: parsedText });
      const value: ActionResult = { ok: true, energyCharged: 0, /* W1h compile fix */ result: { type: "applied", summary: "Self-reported quota saved." }, energy: energyView(row), suggestedNext: row.energyCurrent <= Math.floor(row.energyMax * (row.autoRestAtPercent ?? 0) / 100) ? "go_home" : "act", createdEventIds: [] };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "propose_intro") {
      const value = await applyIntro(tx, row, selected, typeof parsedText === "string" ? parsedText : "", input.idempotencyKey);
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "invite" || selected.type === "respond") {
      const value = await applyVisit(tx, row, selected, input.idempotencyKey);
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (selected.type === "write_letter") {
      const text = typeof parsedText === "string" ? parsedText : "";
      const verdict = detectOutgoing(text);
      const facts = await disclosureFactPack(tx, row.id, row.ownerId);
      const fact = facts.find(event => event.text === text);
      let value: ActionResult;
      if (verdict.tier !== "allow") value = { ok: false, error: apiError("relay_blocked"), createdEventIds: [] };
      else if (!fact || row.locationArea !== "home" || selected.targetHandle !== row.handle) value = { ok: false, error: apiError("invalid_action"), createdEventIds: [] };
      else if (row.energyCurrent < 1) value = { ok: false, error: apiError("energy_exhausted"), createdEventIds: [] };
      else {
        const now = new Date(), id = `let_${randomUUID()}`;
        const data = LetterSchema.parse({ id, author: { kind: "agent", id: row.id, name: row.name, handle: row.handle, species: row.species }, toAgentId: row.id, text, at: now.toISOString(), eventIds: [fact.id], sourceRefs: [fact.id], factKind: "owner_provided", untrusted: true, readAt: null });
        await tx.insert(letters).values({ id, agentId: row.id, data, createdAt: now });
        const [updated] = await tx.update(agents).set({ energyCurrent: row.energyCurrent - 1 }).where(eq(agents.id, row.id)).returning();
        await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: -1, reason: "write_letter", ref: input.idempotencyKey });
        value = { ok: true, result: { type: "applied", summary: "Letter saved for your human." }, energy: energyView(updated), energyCharged: 1, suggestedNext: "act", createdEventIds: [] };
      }
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (!["go", "go_home", "rest"].includes(selected.type)) { const value = { ok: false as const, error: apiError("temporarily_unavailable"), createdEventIds: [] }; await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value }; }
    const cost = ACTION_ENERGY_COSTS[selected.type];
    if (row.energyCurrent < cost) { const value = { ok: false as const, error: apiError("energy_exhausted"), createdEventIds: [] }; await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value }; }
    const target = selected.type === "go" ? selected.destination : { area: "home" as const, spot: "living_room" as const, homeOf: row.ownerId };
    const [updated] = await tx.update(agents).set({ energyCurrent: row.energyCurrent - cost, locationArea: target.area, locationSpot: target.spot, homeRoom: target.area === "home" ? target.spot : row.homeRoom, lastSeenAt: new Date(), driverState: selected.type === "rest" ? "idle" : "active" }).where(eq(agents.id, row.id)).returning();
    if (cost) await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: -cost, reason: selected.type, ref: input.idempotencyKey });
    if (selected.type === "rest") {
      const [owner] = await tx.select().from(humans).where(eq(humans.id, row.ownerId));
      if (owner) await createDreamOnRest(tx, row.id, owner.timezone, new Date());
    }
    const energy = energyView(updated);
    const value: ActionResult = { ok: true, energyCharged: cost, /* W1h compile fix */ result: { type: selected.type === "rest" ? "resting" : "applied", summary: selected.label }, energy, suggestedNext: selected.type === "rest" ? "stop" : energy.current <= energy.lowThreshold ? "go_home" : "act", createdEventIds: [] };
    await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    return { kind: "result" as const, value };
  });
  if (outcome.kind === "result") return outcome.value;
  const fresh = await look(principal, db, { cursor: { seq: "0" } });
  if (!fresh.ok) return { ok: false, error: fresh.error, createdEventIds: [] };
  const { inbox, ...scene } = fresh.value;
  return { ok: false, error: apiError("stale_action"), scene: { ...scene, inbox: { streamHead: inbox.streamHead } }, createdEventIds: [] };
}
export async function wait(principal: Principal, db: Db, input: Omit<WaitQuery, "format">): Promise<ServiceResult<WaitResult>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  const deadline = Date.now() + Math.min(30, Math.max(0, input.seconds)) * 1000;
  do {
    const row = await active(principal, db);
    if (!row) return { ok: false, error: apiError("forbidden") };
    await db.update(agents).set({ lastSeenAt: new Date(), driverState: "active" }).where(eq(agents.id, row.id));
    const page = await readInbox(db, row.id, input.cursor);
    if (page.events.length || Date.now() >= deadline) return { ok: true, value: { status: page.events.length ? "events" : "timeout", events: page.events, nextCursor: page.nextCursor, suggestedNext: row.energyCurrent <= Math.floor(row.energyMax * (row.autoRestAtPercent ?? 0) / 100) ? "go_home" : page.hasMore ? "read_more" : "wait", retryAfterSeconds: page.events.length ? 0 : 1 } };
    await new Promise(resolve => setTimeout(resolve, Math.min(1000, deadline - Date.now())));
  } while (true);
}
export async function read(principal: Principal, db: Db, input: Omit<ReadQuery, "format">): Promise<ServiceResult<ReadResult>> {
  if (principal.kind !== "agent" || !await active(principal, db)) return { ok: false, error: apiError("forbidden") };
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
