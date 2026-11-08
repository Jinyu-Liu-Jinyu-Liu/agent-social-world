import { applyAppearance } from "./appearance";
import { screenPublicAtBarrier, withMessageScreening } from "./message-screening";
import { createHash } from "node:crypto";
import { and, asc, eq, gt, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { HumanSchema, apiError, type Human, type Principal } from "../../contracts";
import { actionRequests, agents, humans, wakeEvents } from "../db/schema";
import { detectOutgoing } from "../safety/detector";
import { nextLocalMidnight } from "./budget";
import type { Db, ServiceResult, WriteOptions } from "./types";
export { HumanSettingsRequestSchema as SettingsInputSchema } from "../../contracts";
import { HumanSettingsRequestSchema as SettingsInputSchema } from "../../contracts";
async function updateHomeSettingsAttempt(principal: Principal, db: Db, input: z.infer<typeof SettingsInputSchema> & WriteOptions): Promise<ServiceResult<Human>> {
  if (principal.kind !== "human") return { ok: false, error: apiError("forbidden") };
  const { idempotencyKey, ...fields } = input;
  const parsed = SettingsInputSchema.safeParse(fields);
  if (!parsed.success) return { ok: false, error: apiError("invalid_action") };
  if (parsed.data.publicName && detectOutgoing(parsed.data.publicName).tier !== "allow") return { ok: false, error: apiError("relay_blocked") };
  const hash = createHash("sha256").update(JSON.stringify(["settings", parsed.data])).digest("hex");
  return db.transaction(async tx => {
    const [rawHuman] = await tx.select().from(humans).where(eq(humans.id, principal.humanId)).for("update");
    if (!rawHuman) return { ok: false, error: apiError("forbidden") };
    const human = { ...rawHuman, latitude: Math.round(rawHuman.latitude * 10) / 10, longitude: Math.round(rawHuman.longitude * 10) / 10 };
    if ((parsed.data.location?.timezone ?? parsed.data.timezone) && (parsed.data.location?.timezone ?? parsed.data.timezone) !== human.timezone) {
      const owned = await tx.select({ id: agents.id }).from(agents).where(eq(agents.ownerId, human.id)).orderBy(asc(agents.id)).for("update");
      const [inFlight] = owned.length ? await tx.select({ id: wakeEvents.id }).from(wakeEvents).where(and(inArray(wakeEvents.agentId, owned.map(a => a.id)), isNull(wakeEvents.deliveredAt), gt(wakeEvents.claimUntil, new Date()))).limit(1) : [];
      if (inFlight) return { ok: false, error: { ...apiError("temporarily_unavailable"), message: "A wake-up is in progress; retry the timezone change shortly." } };
    }
    const [claim] = await tx.insert(actionRequests).values({ actorKind: "human", actorId: human.id, idempotencyKey, requestHash: hash, status: "pending" }).onConflictDoNothing().returning();
    if (!claim) {
      const [previous] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, human.id), eq(actionRequests.idempotencyKey, idempotencyKey)));
      if (!previous || previous.requestHash !== hash || previous.status !== "completed" || !previous.receipt) return { ok: false, error: apiError("conflict") };
      const receipt = previous.receipt as ServiceResult<Human>;
      if (!receipt.ok) return receipt;
      const location = receipt.value?.location;
      if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lng)) return { ok: false, error: apiError("temporarily_unavailable") };
      const sanitized = HumanSchema.safeParse({ ...receipt.value, location: { ...location, lat: Math.round(location.lat * 10) / 10, lng: Math.round(location.lng * 10) / 10 } });
      return sanitized.success ? { ok: true, value: sanitized.data } : { ok: false, error: apiError("temporarily_unavailable") };
    }
    let result: ServiceResult<Human>;
    const data = { ...parsed.data, timezone: parsed.data.location?.timezone ?? parsed.data.timezone };
    const targetId = data.agentLook?.agentId ?? data.agentEnergy?.agentId;
    const [agent] = targetId ? await tx.select().from(agents).where(eq(agents.id, targetId)).for("update") : [];
    const locationChanged = !!data.location && (!human.locationSet || data.location.lat !== Math.round(human.latitude * 10) / 10 || data.location.lng !== Math.round(human.longitude * 10) / 10 || data.location.label !== human.placeLabel);
    const rangeChanged = data.plazaRangeKm !== undefined && data.plazaRangeKm !== human.plazaRangeKm;
    const changes = locationChanged || rangeChanged ? await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "discovery_setting_change"), eq(actionRequests.actorId, human.id), gt(actionRequests.createdAt, new Date(Date.now() - 60 * 60_000)))).orderBy(asc(actionRequests.createdAt)) : [];
    if (changes.length >= 3) result = { ok: false, error: { ...apiError("rate_limited", Math.max(0, changes[0].createdAt.getTime() + 60 * 60_000 - Date.now())), message: "Location or discovery range can be changed at most three times per hour." } };
    else if (data.agentLook && data.agentEnergy && data.agentLook.agentId !== data.agentEnergy.agentId) result = { ok: false, error: apiError("invalid_action") };
    else if (targetId && (!agent || agent.ownerId !== human.id || !!data.agentLook && agent.status !== "active")) result = { ok: false, error: apiError("forbidden") };
    else if (data.agentEnergy && agent && data.agentEnergy.settings.max < agent.energyMax - agent.energyCurrent) result = { ok: false, error: apiError("conflict") };
    else {
      if (data.publicName !== undefined) {
        const verdict = await screenPublicAtBarrier(tx, principal, { action: "update_public_name", key: idempotencyKey, text: data.publicName, context: { human, data } });
        if (verdict.tier !== "allow") return { ok: false, error: apiError(verdict.tier === "block" ? "relay_blocked" : "relay_reconsider") };
      }
      const now = new Date();
      if (agent && data.agentLook) await applyAppearance(tx, agent, { petLook: data.agentLook.petLook });
      if (agent && data.agentEnergy) {
        const maximum = data.agentEnergy.settings.max, spent = agent.energyMax - agent.energyCurrent - agent.energyReserved;
        await tx.update(agents).set({ energyMax: maximum, energyRestUpdatedAt: now, energyCurrent: Math.max(0, maximum - agent.energyReserved - spent), autoRestAtPercent: data.agentEnergy.settings.autoRestAtPercent, ...(data.timezone ? { resetsAt: nextLocalMidnight(now, data.timezone) } : {}) }).where(eq(agents.id, agent.id));
      }
      if (data.timezone) {
        const owned = await tx.select().from(agents).where(eq(agents.ownerId, human.id));
        for (const row of owned) if (row.id !== agent?.id) await tx.update(agents).set({ resetsAt: nextLocalMidnight(now, data.timezone) }).where(eq(agents.id, row.id));
      }
      if (locationChanged || rangeChanged) await tx.insert(actionRequests).values({ actorKind: "discovery_setting_change", actorId: human.id, idempotencyKey, requestHash: hash, status: "completed" });
      const [updated] = await tx.update(humans).set({ publicName: data.publicName ?? human.publicName, ...(data.location && locationChanged ? { latitude: data.location.lat, longitude: data.location.lng, placeLabel: data.location.label, locationSet: true } : {}), ...(data.plazaRangeKm !== undefined ? { plazaRangeKm: data.plazaRangeKm } : {}), ...(data.timezone ? { timezone: data.timezone } : {}), ...(data.spectatorLinesAllowed !== undefined ? { spectatorLinesAllowed: data.spectatorLinesAllowed } : {}), ...(data.householdPublic !== undefined ? { householdPublic: data.householdPublic } : {}) }).where(eq(humans.id, human.id)).returning();
      result = { ok: true, value: HumanSchema.parse({ id: updated.id, publicName: updated.publicName, location: { lat: Math.round(updated.latitude * 10) / 10, lng: Math.round(updated.longitude * 10) / 10, label: updated.placeLabel }, ...(!updated.locationSet ? { locationSet: false } : {}), plazaRangeKm: updated.plazaRangeKm, timezone: updated.timezone, spectatorLinesAllowed: updated.spectatorLinesAllowed, ...(updated.householdPublic ? { householdPublic: true } : {}), createdAt: updated.createdAt.toISOString() }) };
    }
    await tx.update(actionRequests).set({ status: "completed", receipt: result }).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, human.id), eq(actionRequests.idempotencyKey, idempotencyKey)));
    return result;
  });
}

export async function updateHomeSettings(principal: Principal, db: Db, input: z.infer<typeof SettingsInputSchema> & WriteOptions): Promise<ServiceResult<Human>> {
  return withMessageScreening(principal, db, () => updateHomeSettingsAttempt(principal, db, input), error => ({ ok: false, error }));
}
