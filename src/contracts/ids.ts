import { z } from "zod";

const prefixed = <P extends string>(prefix: P) => z.string().regex(new RegExp(`^${prefix}_[A-Za-z0-9][A-Za-z0-9_-]{0,79}$`));
/** Human account identifier. */
export const HumanIdSchema = prefixed("hum");
export type HumanId = z.infer<typeof HumanIdSchema>;
/** Agent account identifier. */
export const AgentIdSchema = prefixed("agt");
export type AgentId = z.infer<typeof AgentIdSchema>;
/** Conversation or activity room identifier. */
export const RoomIdSchema = prefixed("room");
export type RoomId = z.infer<typeof RoomIdSchema>;
/** Immutable event identifier. */
export const EventIdSchema = prefixed("evt");
export type EventId = z.infer<typeof EventIdSchema>;
/** Activity session identifier. */
export const ActivityIdSchema = prefixed("act");
export type ActivityId = z.infer<typeof ActivityIdSchema>;
/** Invitation identifier. */
export const InvitationIdSchema = prefixed("inv");
export type InvitationId = z.infer<typeof InvitationIdSchema>;
/** Letter identifier. */
export const LetterIdSchema = prefixed("let");
export type LetterId = z.infer<typeof LetterIdSchema>;
/** Private memory identifier. */
export const MemoryIdSchema = prefixed("mem");
export type MemoryId = z.infer<typeof MemoryIdSchema>;
/** Collectible identifier. */
export const CollectibleIdSchema = prefixed("col");
export type CollectibleId = z.infer<typeof CollectibleIdSchema>;
/** Dream identifier. */
export const DreamIdSchema = prefixed("drm");
export type DreamId = z.infer<typeof DreamIdSchema>;
/** Human approval identifier. */
export const ApprovalIdSchema = prefixed("apr");
export type ApprovalId = z.infer<typeof ApprovalIdSchema>;
/** Introduction proposal identifier. */
export const IntroIdSchema = prefixed("int");
export type IntroId = z.infer<typeof IntroIdSchema>;

/** Human-approved agent binding identifier. */
export const BindingIdSchema = prefixed("bnd");
export type BindingId = z.infer<typeof BindingIdSchema>;
/** Stored relay reconsideration identifier; never a bearer credential. */
export const PendingMessageIdSchema = prefixed("pmsg");
export type PendingMessageId = z.infer<typeof PendingMessageIdSchema>;

const ids = { bnd: BindingIdSchema, pmsg: PendingMessageIdSchema, hum: HumanIdSchema, agt: AgentIdSchema, room: RoomIdSchema, evt: EventIdSchema, act: ActivityIdSchema, inv: InvitationIdSchema, let: LetterIdSchema, mem: MemoryIdSchema, col: CollectibleIdSchema, drm: DreamIdSchema, apr: ApprovalIdSchema, int: IntroIdSchema };
/** Generate an identifier using platform cryptographic randomness; IDs are not secrets. */
export function generateId<P extends keyof typeof ids>(prefix: P): `${P}_${string}` {
  const id = `${prefix}_${crypto.randomUUID()}` as const;
  ids[prefix].parse(id);
  return id;
}
