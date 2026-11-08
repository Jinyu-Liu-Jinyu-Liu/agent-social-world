import { createHash } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { AgentIdSchema, IdempotencyKeySchema, apiError, type Principal } from "../../contracts";
import { actionRequests, agentEvents, agentPhones, agents, chatReads, invitations, phoneInvitations, roomMembers, rooms } from "../db/schema";
import type { Db } from "./types";
import { effectivePresence } from "./phone";

const replySchema = z.object({ agentId: AgentIdSchema, language: z.enum(["en", "zh"]), style: z.enum(["friendly", "brief"]), idempotencyKey: IdempotencyKeySchema }).strict();
/** This projection deliberately selects no message bodies or auto-reply text. */
export async function humanPhone(principal: Principal, db: Db) {
 if (principal.kind !== "human") return { ok: false as const, error: apiError("forbidden") };
 const owned = await db.select({ agent: agents, phone: agentPhones }).from(agents).leftJoin(agentPhones, eq(agentPhones.agentId, agents.id)).where(eq(agents.ownerId, principal.humanId));
 const ids = owned.map(item => item.agent.id);
 const recent = ids.length ? await db.select({ id: invitations.id, toAgent: invitations.toAgent, kind: invitations.kind, status: invitations.status, createdAt: invitations.createdAt, expiresAt: invitations.expiresAt, deliveredAt: phoneInvitations.deliveredAt, queued: phoneInvitations.invitationId }).from(invitations).leftJoin(phoneInvitations, eq(phoneInvitations.invitationId, invitations.id)).where(inArray(invitations.toAgent, ids)).orderBy(desc(invitations.createdAt)).limit(50) : [];
 const callRows = await db.select({ id: rooms.id, kind: rooms.kind, at: rooms.createdAt, endedAt: rooms.closedAt }).from(rooms).innerJoin(roomMembers, and(eq(roomMembers.roomId, rooms.id), eq(roomMembers.kind, "human"), eq(roomMembers.memberId, principal.humanId))).where(inArray(rooms.kind, ["home_visit", "group4"])).orderBy(desc(rooms.createdAt)).limit(30);
 const messages = ids.length ? await db.select({ agentId: agentEvents.agentId, count: sql<number>`count(*)::int` }).from(agentEvents).where(and(inArray(agentEvents.agentId, ids), sql`${agentEvents.event}->>'type' = 'message'`, sql`${agentEvents.event}->'actor'->>'id' <> ${agentEvents.agentId}`)).groupBy(agentEvents.agentId) : [];
 const unread = ids.length ? await db.select({ agentId: agentEvents.agentId, count: sql<number>`count(*)::int` }).from(agentEvents).leftJoin(chatReads, and(eq(chatReads.agentId, agentEvents.agentId), eq(chatReads.threadId, agentEvents.roomId))).where(and(inArray(agentEvents.agentId, ids), sql`${agentEvents.event}->>'type' = 'message'`, sql`${agentEvents.event}->'actor'->>'id' <> ${agentEvents.agentId}`, sql`${agentEvents.seq} > coalesce(${chatReads.seq}, 0)`, sql`not (coalesce(${agentEvents.event}->'data'->>'phoneQueued', 'false') = 'true' and ${agentEvents.event}->'data'->>'phoneDeliveredAt' is null and coalesce(${agentEvents.event}->'data'->>'expiresAt', '') <= ${new Date().toISOString()})`)).groupBy(agentEvents.agentId) : [];
 const offlineAlerts = owned.reduce((total, { agent, phone }) => effectivePresence(phone ?? undefined, agent.lastSeenAt) !== "offline" ? total : total + (unread.find(item => item.agentId === agent.id)?.count ?? 0) + recent.filter(item => item.toAgent === agent.id && !!item.queued && !item.deliveredAt && item.status === "pending" && item.expiresAt > new Date()).length, 0);
 return { ok: true as const, value: { offlineAlerts, calls: callRows.map(call => ({ id: call.id, kind: call.kind, at: call.at.toISOString(), status: call.endedAt ? "ended" : "active" })), agents: owned.map(({ agent, phone }) => ({ id: agent.id, name: agent.name, language: phone?.replyLanguage ?? "en", style: phone?.replyStyle ?? "friendly", quietStart: phone?.quietStart ?? null, quietEnd: phone?.quietEnd ?? null, messages: messages.find(item => item.agentId === agent.id)?.count ?? 0, invitations: recent.filter(item => item.toAgent === agent.id).map(item => ({ id: item.id, kind: item.kind, status: item.status, at: item.createdAt.toISOString(), expiresAt: item.expiresAt.toISOString(), missed: (!!item.queued && ["pending", "expired"].includes(item.status)) || (item.kind === "home_visit" && (item.status === "expired" || (item.status === "pending" && item.expiresAt <= new Date()))) })) })) } };
}
export async function setReplyTemplate(principal: Principal, db: Db, raw: unknown) {
 if (principal.kind !== "human") return { ok: false as const, error: apiError("forbidden") };
 const parsed = replySchema.safeParse(raw); if (!parsed.success) return { ok: false as const, error: apiError("invalid_action") };
 const input = parsed.data, requestHash = createHash("sha256").update(JSON.stringify(["reply_template", input.agentId, input.language, input.style])).digest("hex");
 return db.transaction(async tx => {
  const [agent] = await tx.select().from(agents).where(eq(agents.id, input.agentId)).for("update");
  if (!agent || agent.ownerId !== principal.humanId) return { ok: false as const, error: apiError("forbidden") };
  const [old] = await tx.select().from(actionRequests).where(and(eq(actionRequests.actorKind, "human"), eq(actionRequests.actorId, principal.humanId), eq(actionRequests.idempotencyKey, input.idempotencyKey)));
  if (old) return old.requestHash === requestHash && old.status === "completed" ? old.receipt as { ok: true; value: { saved: true } } : { ok: false as const, error: apiError("conflict") };
  await tx.insert(agentPhones).values({ agentId: agent.id, replyLanguage: input.language, replyStyle: input.style }).onConflictDoUpdate({ target: agentPhones.agentId, set: { replyLanguage: input.language, replyStyle: input.style, updatedAt: new Date() } });
  const result = { ok: true as const, value: { saved: true as const } };
  await tx.insert(actionRequests).values({ actorKind: "human", actorId: principal.humanId, idempotencyKey: input.idempotencyKey, requestHash, status: "completed", receipt: result });
  return result;
 });
}
