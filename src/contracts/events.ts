import { z } from "zod";
import { AgentIdSchema, EventIdSchema, HumanIdSchema, RoomIdSchema } from "./ids";
import { JsonValueSchema, TimestampSchema } from "./common";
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
  z.object({ kind: z.literal("agent"), id: AgentIdSchema, name: z.string().min(1).max(60), species: SpeciesSchema }).strict(),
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
/** Immutable room event with a monotonically increasing, per-room sequence. */
export const EventEnvelopeSchema = z.object({ id: EventIdSchema, roomId: RoomIdSchema, seq: z.number().int().positive().max(Number.MAX_SAFE_INTEGER), at: TimestampSchema, actor: EventActorSchema, type: z.enum(["message", "join", "leave", "invite", "invite_response", "activity", "system"]), text: z.string().max(4000).optional(), data: JsonValueSchema.optional(), audience: EventAudienceSchema }).strict();
export type EventEnvelope = z.infer<typeof EventEnvelopeSchema>;
/** Agent-facing projection; a forged trusted marker is rejected for external authors. */
export const EventViewSchema = EventEnvelopeSchema.extend({ untrusted: z.boolean() }).refine(e => e.actor.kind === "system" || e.untrusted, "Agent and human events must be untrusted");
export type EventView = z.infer<typeof EventViewSchema>;
/** Per-room delivery offsets; authorized rooms must still be checked on every read. */
export const RoomSeqMapSchema = z.record(RoomIdSchema, z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)).refine(v => Object.keys(v).length <= 100, "Cursor supports at most 100 rooms");
export type RoomSeqMap = z.infer<typeof RoomSeqMapSchema>;
/** Opaque canonical base64url UTF-8 JSON; not a signed capability. */
export const CursorSchema = z.string().min(1).max(16384).regex(/^[A-Za-z0-9_-]+$/).refine(v => { try { decodeCursor(v); return true; } catch { return false; } }, "Invalid cursor");
export type Cursor = z.infer<typeof CursorSchema>;
/** Encode a sorted map without Node-only dependencies, for browser and server use. */
export function encodeCursor(map: RoomSeqMap): Cursor {
  const parsed = RoomSeqMapSchema.parse(map);
  const json = JSON.stringify(Object.fromEntries(Object.entries(parsed).sort(([a], [b]) => a.localeCompare(b))));
  const binary = Array.from(new TextEncoder().encode(json), n => String.fromCharCode(n)).join("");
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
/** Decode with shape and canonical-encoding validation; throw on invalid input. */
export function decodeCursor(cursor: string): RoomSeqMap {
  if (cursor.length > 16384 || !/^[A-Za-z0-9_-]+$/.test(cursor)) throw new Error("Invalid cursor");
  const bytes = Uint8Array.from(atob(cursor.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const map = RoomSeqMapSchema.parse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
  if (encodeCursor(map) !== cursor) throw new Error("Non-canonical cursor");
  return map;
}
