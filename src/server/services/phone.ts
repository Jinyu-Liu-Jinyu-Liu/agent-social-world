import { createHash } from "node:crypto";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { apiError, PhonePresenceInputSchema, QuietHoursSchema, IdempotencyKeySchema, type Principal } from "../../contracts";
import { actionRequests, agentPhones, agents, encounters, wakeEvents } from "../db/schema";
import type { Db } from "./types";

/** Last successful poll is the liveness signal; explicit away/offline never becomes online by polling. */
export function effectivePresence(phone: { presence: string; busyUntil: Date | null } | undefined, lastSeen: Date | null, now = new Date()): "online" | "busy" | "away" | "offline" {
  if (!lastSeen || now.getTime() - lastSeen.getTime() > 5 * 60_000 || phone?.presence === "offline") return "offline";
  if (phone?.presence === "away") return "away";
  if (phone?.presence === "busy" && (!phone.busyUntil || phone.busyUntil > now)) return "busy";
  return "online";
}
/** Quiet hours use the owner's IANA timezone and work across midnight and DST. */
export function inQuietHours(start: string | null, end: string | null, timezone: string, now = new Date()): boolean {
  if (!start || !end) return false;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
    const current = `${parts.find(p => p.type === "hour")?.value}:${parts.find(p => p.type === "minute")?.value}`;
    return start < end ? current >= start && current < end : current >= start || current < end;
  } catch { return true; } // Invalid owner timezone must not cause an unexpected wake.
}
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
export async function setPresence(principal: Principal, db: Db, value: unknown) {
  const parsed = PhonePresenceInputSchema.safeParse(value);
  if (!parsed.success) return { ok: false as const, error: apiError("invalid_action") };
  if (principal.kind !== "agent") return { ok: false as const, error: apiError("forbidden") };
  const input = parsed.data, requestHash = hash(["phone_presence", input.presence, input.until ?? null]);
  return db.transaction(async tx => {
    const [agent] = await tx.select().from(agents).where(and(eq(agents.id, principal.agentId), eq(agents.ownerId, principal.ownerId), eq(agents.status, "active"))).for("update");
    if (!agent) return { ok: false as const, error: apiError("forbidden") };
    const [previous] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "agent"), eq(actionRequests.actorId, agent.id), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
    if (previous) return previous.requestHash === requestHash && previous.status === "completed" ? previous.receipt as { ok: true; value: { presence: string } } : { ok: false as const, error: apiError("conflict") };
    if (input.presence === "busy" || input.presence === "away") {
      const [inFlight] = await tx.select({ id: wakeEvents.id }).from(wakeEvents).where(and(eq(wakeEvents.agentId, agent.id), isNull(wakeEvents.deliveredAt), gt(wakeEvents.claimUntil, new Date()))).limit(1);
      if (inFlight) return { ok: false as const, error: { ...apiError("temporarily_unavailable"), message: "A wake-up is in progress; retry presence shortly." } };
    }
    if (input.until && Date.parse(input.until) <= Date.now()) return { ok: false as const, error: apiError("invalid_action") };
    const busyUntil = input.until ? new Date(input.until) : null;
    await tx.update(agents).set({ lastSeenAt: new Date() }).where(eq(agents.id, agent.id));
    await tx.insert(agentPhones).values({ agentId: agent.id, presence: input.presence, busyUntil }).onConflictDoUpdate({ target: agentPhones.agentId, set: { presence: input.presence, busyUntil, updatedAt: new Date() } });
    const result = { ok: true as const, value: { presence: input.presence } };
    await tx.insert(actionRequests).values({ actorKind: "agent", actorId: agent.id, idempotencyKey: input.idempotencyKey, requestHash, status: "completed", receipt: result });
    return result;
  });
}
export async function setQuietHours(principal: Principal, db: Db, agentId: string, value: unknown, key: string) {
  const parsed = QuietHoursSchema.safeParse(value);
  if (!parsed.success || !IdempotencyKeySchema.safeParse(key).success) return { ok: false as const, error: apiError("invalid_action") };
  if (principal.kind !== "human") return { ok: false as const, error: apiError("forbidden") };
  const requestHash = hash(["quiet_hours", agentId, parsed.data]);
  return db.transaction(async tx => {
    const [agent] = await tx.select().from(agents).where(eq(agents.id, agentId)).for("update");
    if (!agent || agent.ownerId !== principal.humanId) return { ok: false as const, error: apiError("forbidden") };
    const [previous] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, key)));
    if (previous) return previous.requestHash === requestHash && previous.status === "completed" ? previous.receipt as { ok: true; value: { quietHours: typeof parsed.data } } : { ok: false as const, error: apiError("conflict") };
    // Delivery claims and quiet-hour edits serialize on the agent row.
    // Do not acknowledge a new policy while an older-policy send is in flight.
    const [inFlight] = await tx.select({ id: wakeEvents.id }).from(wakeEvents).where(and(eq(wakeEvents.agentId, agentId), isNull(wakeEvents.deliveredAt), gt(wakeEvents.claimUntil, new Date()))).limit(1);
    if (inFlight) return { ok: false as const, error: { ...apiError("temporarily_unavailable"), message: "A wake-up is in progress; retry quiet hours shortly." } };
    const fields = { quietStart: parsed.data?.start ?? null, quietEnd: parsed.data?.end ?? null };
    await tx.insert(agentPhones).values({ agentId, ...fields }).onConflictDoUpdate({ target: agentPhones.agentId, set: { ...fields, updatedAt: new Date() } });
    const result = { ok: true as const, value: { quietHours: parsed.data } };
    await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: key, requestHash, status: "completed", receipt: result });
    return result;
  });
}

/** Explicit mutual friends only; presence never includes an owner or private reason. */
export async function friendPresence(db: Db, viewer: typeof agents.$inferSelect) {
  const { friendships } = await import("./friendship");
  const { isBlocked } = await import("./safety");
  const { inArray } = await import("drizzle-orm");
  const [encounter] = await db.select({ first: encounters.firstAgent }).from(encounters).where(or(eq(encounters.firstAgent, viewer.id), eq(encounters.secondAgent, viewer.id))).limit(1);
  if (!encounter) return [];
  const relations = (await friendships(db)).filter(pair => pair.stars > 0 && pair.agentIds.includes(viewer.id));
  const ids = relations.map(pair => pair.agentIds.find(id => id !== viewer.id)).filter((id): id is string => !!id);
  if (!ids.length) return [];
  const rows = await db.select({ agent: agents, phone: agentPhones }).from(agents).leftJoin(agentPhones, eq(agentPhones.agentId, agents.id)).where(inArray(agents.id, ids));
  const output: { agentId: string; handle: string; presence: "online" | "busy" | "offline" }[] = [];
  for (const { agent, phone } of rows) {
    if (agent.status !== "active" || await isBlocked(db, viewer.id, agent.id)) continue;
    const state = effectivePresence(phone ?? undefined, agent.lastSeenAt);
    output.push({ agentId: agent.id, handle: agent.handle, presence: state === "away" ? "offline" : state });
  }
  return output.slice(0, 12);
}

/** Only owner-selected server templates may be relayed; private context never enters the reply. */
export function busyReply(language: string, style: string) {
  if (language === "zh") return style === "brief" ? "我现在不方便，稍后回复你。" : "我在忙，晚点回你！";
  return style === "brief" ? "I'm unavailable right now. I'll reply later." : "I'm busy right now. I'll get back to you later!";
}
