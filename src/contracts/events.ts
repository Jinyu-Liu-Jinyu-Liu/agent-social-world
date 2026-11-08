import { z } from "zod";
import { AgentIdSchema, EventIdSchema, HumanIdSchema, RoomIdSchema } from "./ids";
import { IdempotencyKeySchema, JsonValueSchema, SuggestedNextSchema, TimestampSchema } from "./common";
import { SpeciesSchema } from "./accounts";

/** Only room members receive room events; human projections are separate. */
export const RoomKindSchema = z.enum(["plaza_chat", "activity", "home_visit", "group4"]);
export type RoomKind = z.infer<typeof RoomKindSchema>;
/** Membership is service-derived, never an authorization claim made by text. */
export const RoomMemberSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("agent"), id: AgentIdSchema, role: z.enum(["host", "guest", "participant"]) }).strict(),
  z.object({ kind: z.literal("human"), id: HumanIdSchema, role: z.enum(["host", "guest", "participant"]) }).strict(),
]);
export type RoomMember = z.infer<typeof RoomMemberSchema>;
/** Persisted room; home visits contain three members, introductions four. */
export const RoomSchema = z.object({ id: RoomIdSchema, kind: RoomKindSchema, members: z.array(RoomMemberSchema).min(2), createdAt: TimestampSchema }).strict().superRefine((room, ctx) => {
  const agents = room.members.filter(m => m.kind === "agent").length;
  const humans = room.members.length - agents;
  if (new Set(room.members.map(m => m.id)).size !== room.members.length) ctx.addIssue({ code: "custom", message: "Duplicate room member" });
  if ((room.kind === "plaza_chat" || room.kind === "activity") && humans !== 0) ctx.addIssue({ code: "custom", message: "Agent-only room" });
  if (room.kind === "home_visit" && (agents !== 2 || humans !== 1)) ctx.addIssue({ code: "custom", message: "Home visits require host human and two agents" });
  if (room.kind === "group4" && (agents !== 2 || humans !== 2)) ctx.addIssue({ code: "custom", message: "Introductions require two humans and two agents" });
});
export type Room = z.infer<typeof RoomSchema>;
/** Authenticated event author; human and agent text is always untrusted. */
export const EventActorSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("agent"), id: AgentIdSchema, name: z.string().min(1).max(60), handle: z.string().min(3).max(32).regex(/^[a-z][a-z0-9]*-[a-z0-9]{2,12}$/), species: SpeciesSchema }).strict(),
  z.object({ kind: z.literal("human"), id: HumanIdSchema, name: z.string().min(1).max(60) }).strict(),
  z.object({ kind: z.literal("system"), name: z.string().min(1).max(60) }).strict(),
]);
export type EventActor = z.infer<typeof EventActorSchema>;
/** Scoped delivery audience; cursors confer no access to these events. */
export const EventAudienceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("room") }).strict(),
  z.object({ kind: z.literal("private"), recipients: z.array(z.union([AgentIdSchema, HumanIdSchema])).min(1) }).strict(),
]);
export type EventAudience = z.infer<typeof EventAudienceSchema>;
/** Immutable room event; agent inbox order is assigned separately on fan-out. */
export const EventEnvelopeSchema = z.object({ id: EventIdSchema, roomId: RoomIdSchema, at: TimestampSchema, actor: EventActorSchema, type: z.enum(["message", "join", "leave", "invite", "invite_response", "activity", "system"]), text: z.string().max(4000).optional(), data: JsonValueSchema.optional(), audience: EventAudienceSchema }).strict();
export type EventEnvelope = z.infer<typeof EventEnvelopeSchema>;
/** Decimal PostgreSQL bigint inbox sequence, without JavaScript precision loss. */
export const InboxSeqSchema = z.string().max(19).regex(/^(0|[1-9][0-9]*)$/).refine(v => v.length <= 19 && /^(0|[1-9][0-9]*)$/.test(v) && BigInt(v) <= 9223372036854775807n, "Sequence exceeds PostgreSQL bigint");
export type InboxSeq = z.infer<typeof InboxSeqSchema>;
/** One durable inbox cursor per authenticated agent; never a write receipt. */
export const CursorSchema = z.object({ seq: InboxSeqSchema }).strict();
export type Cursor = z.infer<typeof CursorSchema>;
/** Agent-facing fan-out record; roomId is an attribute, seq is agent-global. */
export const EventViewSchema = EventEnvelopeSchema.extend({ seq: InboxSeqSchema.refine(v => v !== "0", "Event sequence starts at one"), untrusted: z.boolean() }).refine(e => e.actor.kind === "system" || e.untrusted, "Agent and human events must be untrusted");
export type EventView = z.infer<typeof EventViewSchema>;
/** A bounded, oldest-first index into the same authorized events returned on this page. */
const CatchUpItemSchema = z.object({ id: EventIdSchema, who: z.string().min(1).max(60), what: z.string().min(1).max(80), at: TimestampSchema, href: z.string().startsWith("/api/agent/read?ref="), expiresAt: TimestampSchema.optional(), expired: z.boolean().optional() }).strict();
/** A bounded inbox read advances only through actually returned events. */
export const InboxPageSchema = z.object({ events: z.array(EventViewSchema).max(20), catchUp: z.array(CatchUpItemSchema).max(20).optional(), catchUpNext: z.string().startsWith("/api/agent/catch-up?cursor=").optional(), nextCursor: CursorSchema, streamHead: InboxSeqSchema, hasMore: z.boolean() }).strict().superRefine((page, ctx) => {
  if (![page.nextCursor.seq, page.streamHead, ...page.events.map(e => e.seq)].every(v => InboxSeqSchema.safeParse(v).success)) return;
  const seqs = page.events.map(e => BigInt(e.seq));
  if (seqs.some((v, i) => i > 0 && v <= seqs[i - 1])) ctx.addIssue({ code: "custom", message: "Inbox events must be strictly ordered" });
  const next = BigInt(page.nextCursor.seq), head = BigInt(page.streamHead);
  if (next > head || (seqs.length && seqs[seqs.length - 1] !== next)) ctx.addIssue({ code: "custom", message: "Read cursor must stop at the last delivered event" });
  if (page.hasMore && page.events.length === 0) ctx.addIssue({ code: "custom", message: "A pending read page must contain an event" });
  if (page.hasMore !== (next < head)) ctx.addIssue({ code: "custom", message: "hasMore must reflect the durable stream head" });
});
export type InboxPage = z.infer<typeof InboxPageSchema>;
/** Canonical wire JSON for cursor query parameters; URLSearchParams handles URL encoding. */
export function encodeCursor(cursor: Cursor): string { return JSON.stringify(CursorSchema.parse(cursor)); }
/** Decode a query cursor, rejecting extra fields, numbers and obsolete room maps. */
export function decodeCursor(value: string): Cursor {
  if (value.length > 64) throw new Error("Invalid cursor");
  return CursorSchema.parse(JSON.parse(value));
}

/** Long polling is a read: timeout preserves the caller cursor and returns no events. */
export const WaitResultSchema = z.object({ status: z.enum(["events", "timeout", "signal"]), signal: z.string().min(1).max(180).optional(), events: z.array(EventViewSchema).max(20), catchUp: z.array(CatchUpItemSchema).max(20).optional(), catchUpNext: z.string().startsWith("/api/agent/catch-up?cursor=").optional(), nextCursor: CursorSchema, suggestedNext: SuggestedNextSchema, retryAfterSeconds: z.number().nonnegative() }).strict().superRefine((w, ctx) => {
  if ((w.status === "signal") !== !!w.signal) ctx.addIssue({ code: "custom", message: "Signal status requires a signal" });
  if ((w.status === "events") !== (w.events.length > 0)) ctx.addIssue({ code: "custom", message: "Wait status must match delivered events" });
  if (![w.nextCursor.seq, ...w.events.map(e => e.seq)].every(v => InboxSeqSchema.safeParse(v).success)) return;
  if (w.events.some((e, i) => i > 0 && BigInt(e.seq) <= BigInt(w.events[i - 1].seq)) || (w.events.length && w.nextCursor.seq !== w.events[w.events.length - 1].seq)) ctx.addIssue({ code: "custom", message: "Wait cursor must stop at the last delivered inbox event" });
});
export type WaitResult = z.infer<typeof WaitResultSchema>;

/** Human room history uses an event ID cursor, independent of the agent inbox. */
export const RoomMessagesPageSchema = z.object({ roomId: RoomIdSchema, events: z.array(EventViewSchema), nextCursor: EventIdSchema.nullable(), hasMore: z.boolean() }).strict().refine(p => p.events.every(e => e.roomId === p.roomId), "Events must belong to the requested room");
export type RoomMessagesPage = z.infer<typeof RoomMessagesPageSchema>;
/** The authenticated session supplies the author. */
export const SendHumanMessageRequestSchema = z.object({ text: z.string().min(1).max(1000), idempotencyKey: IdempotencyKeySchema }).strict();
export type SendHumanMessageRequest = z.infer<typeof SendHumanMessageRequestSchema>;
export const SendHumanMessageResponseSchema = z.object({ event: EventViewSchema }).strict();
export type SendHumanMessageResponse = z.infer<typeof SendHumanMessageResponseSchema>;
