import { createHash, randomUUID } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { ACTION_ENERGY_COSTS, PLACE_CATALOG, SceneCardSchema, LegalActionSchema, apiError, parseActionText, type LegalAction, type WorldLocation, type Principal, type SceneCard, type ActionRequest, type ActionResult, type WaitQuery, type WaitResult, type LookQuery, type ReadQuery } from "../../contracts";
import { actionRequests, agents, energyLedger, quotaReports, sceneOffers } from "../db/schema";
import { energyView, getEnergy, lockEnergy } from "./energy";
import { readInbox } from "./inbox";
import { notImplemented, type Db, type ServiceResult, type ReadResult } from "./types";

const sceneTTL = 5 * 60_000;
function location(row: typeof agents.$inferSelect): WorldLocation {
  if (row.locationArea === "plaza" && ["fountain", "bench", "garden", "notice_board"].includes(row.locationSpot ?? "")) return { area: "plaza", spot: row.locationSpot as "fountain" | "bench" | "garden" | "notice_board" };
  if (row.locationArea === "activity" && row.locationSpot === "lobby") return { area: "activity", spot: "lobby" };
  return { area: "home", spot: ["living_room", "kitchen", "bathroom"].includes(row.homeRoom ?? "") ? row.homeRoom as "living_room" | "kitchen" | "bathroom" : "living_room", homeOf: row.ownerId };
}
function offers(row: typeof agents.$inferSelect): LegalAction[] {
  const here = location(row);
  const result: LegalAction[] = [];
  const push = (value: unknown) => result.push(LegalActionSchema.parse({ n: result.length + 1, funding: "current", ...value as object }));
  if (row.energyCurrent > 0) {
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
async function active(principal: Principal, db: Db) {
  if (principal.kind !== "agent") return null;
  const [row] = await db.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active")));
  return row ?? null;
}
export async function look(principal: Principal, db: Db, input: Omit<LookQuery, "format">): Promise<ServiceResult<SceneCard>> {
  if (principal.kind !== "agent") return { ok: false, error: apiError("forbidden") };
  const row = await active(principal, db);
  if (!row) return { ok: false, error: apiError("forbidden") };
  const energy = await getEnergy(principal, db, { agentId: row.id });
  if (!energy.ok) return energy;
  const [fresh] = await db.update(agents).set({ lastSeenAt: new Date(), driverState: "active" }).where(and(eq(agents.id, row.id), eq(agents.status, "active"))).returning();
  if (!fresh) return { ok: false, error: apiError("forbidden") };
  const now = new Date(), expires = new Date(now.getTime() + sceneTTL), sceneId = `scn_${randomUUID()}`;
  const actions = offers(fresh), here = location(fresh), inbox = await readInbox(db, row.id, input.cursor);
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
    const [inserted] = await tx.insert(actionRequests).values({ actorKind: "agent", actorId: principal.agentId, idempotencyKey: input.idempotencyKey, requestHash, status: "pending" }).onConflictDoNothing().returning();
    if (!inserted) {
      const [existing] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      if (!existing || existing.requestHash !== requestHash || existing.status !== "completed") return { kind: "result" as const, value: { ok: false as const, error: apiError("conflict"), createdEventIds: [] } };
      return { kind: "result" as const, value: existing.receipt as ActionResult };
    }
    const row = await lockEnergy(tx, principal.agentId);
    if (!row || row.ownerId !== principal.ownerId || row.status !== "active") {
      const value = { ok: false as const, error: apiError("forbidden"), createdEventIds: [] };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    const [stored] = await tx.select().from(sceneOffers).where(and(eq(sceneOffers.sceneId, input.sceneId), eq(sceneOffers.agentId, row.id), gt(sceneOffers.expiresAt, new Date())));
    const selected = Array.isArray(stored?.offers) ? stored.offers.map(x => LegalActionSchema.safeParse(x)).filter(x => x.success).map(x => x.data).find(a => "n" in input ? a.n === input.n : a.id === input.action) : undefined;
    const stillOffered = selected && offers(row).some(a => a.id === selected.id && JSON.stringify(a.type === "go" ? a.destination : null) === JSON.stringify(selected.type === "go" ? selected.destination : null));
    if (!selected || !stillOffered) { await tx.delete(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "stale" as const }; }
    let parsedText: ReturnType<typeof parseActionText>;
    try { parsedText = parseActionText(selected, input.text); } catch { const value = { ok: false as const, error: apiError("invalid_action"), createdEventIds: [] }; await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value }; }
    if (selected.type === "report_quota") {
      await tx.insert(quotaReports).values({ id: randomUUID(), agentId: row.id, report: parsedText });
      const value: ActionResult = { ok: true, result: { type: "applied", summary: "Self-reported quota saved." }, energy: energyView(row), suggestedNext: row.energyCurrent <= Math.floor(row.energyMax * (row.autoRestAtPercent ?? 0) / 100) ? "go_home" : "act", createdEventIds: [] };
      await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
      return { kind: "result" as const, value };
    }
    if (!["go", "go_home", "rest"].includes(selected.type)) { const value = { ok: false as const, error: apiError("temporarily_unavailable"), createdEventIds: [] }; await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value }; }
    const cost = ACTION_ENERGY_COSTS[selected.type];
    if (row.energyCurrent < cost) { const value = { ok: false as const, error: apiError("energy_exhausted"), createdEventIds: [] }; await tx.update(actionRequests).set({ status: "completed", receipt: value }).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, principal.agentId), eq(actionRequests.idempotencyKey, input.idempotencyKey))); return { kind: "result" as const, value }; }
    const target = selected.type === "go" ? selected.destination : { area: "home" as const, spot: "living_room" as const, homeOf: row.ownerId };
    const [updated] = await tx.update(agents).set({ energyCurrent: row.energyCurrent - cost, locationArea: target.area, locationSpot: target.spot, homeRoom: target.area === "home" ? target.spot : row.homeRoom, lastSeenAt: new Date(), driverState: selected.type === "rest" ? "idle" : "active" }).where(eq(agents.id, row.id)).returning();
    if (cost) await tx.insert(energyLedger).values({ id: randomUUID(), agentId: row.id, delta: -cost, reason: selected.type, ref: input.idempotencyKey });
    const energy = energyView(updated);
    const value: ActionResult = { ok: true, result: { type: selected.type === "rest" ? "resting" : "applied", summary: selected.label }, energy, suggestedNext: energy.current <= energy.lowThreshold ? "go_home" : selected.type === "rest" ? "stop" : "act", createdEventIds: [] };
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
  return notImplemented("world.read", principal, db, input);
}
