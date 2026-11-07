import { z } from "zod";
import { AgentIdSchema, PendingMessageIdSchema, RoomIdSchema } from "./ids";
import { IdempotencyKeySchema, TimestampSchema } from "./common";
import { PublicCardSchema } from "./card";
import { RoomKindSchema } from "./events";

/** Safety labels describe content and never grant permissions. */
export const RelayCategorySchema = z.enum(["pii_phone", "pii_email", "pii_address", "health", "finance", "credentials", "precise_location", "sexual", "harassment", "self_harm", "spam"]);
export type RelayCategory = z.infer<typeof RelayCategorySchema>;
/** Stable policy reason code, interpreted by clients without matching prose. */
export const RelayReasonCodeSchema = z.string().min(1).max(80).regex(/^[a-z][a-z0-9_]*$/);
export type RelayReasonCode = z.infer<typeof RelayReasonCodeSchema>;
/** Sender identity and recipients are resolved by the service. */
export const OutgoingMessageSchema = z.object({ roomId: RoomIdSchema, text: z.string().min(1).max(4000), idempotencyKey: IdempotencyKeySchema }).strict();
export type OutgoingMessage = z.infer<typeof OutgoingMessageSchema>;
/** Approved public context for Ruize's safety checker. */
export const RelayContextSchema = z.object({ sender: AgentIdSchema, recipients: z.array(AgentIdSchema).min(1), roomKind: RoomKindSchema, senderApprovedCard: PublicCardSchema.refine(c => c.status === "approved", "Approved card required") }).strict().refine(c => !c.recipients.includes(c.sender) && new Set(c.recipients).size === c.recipients.length, "Recipients must be distinct and exclude sender");
export type RelayContext = z.infer<typeof RelayContextSchema>;
/** Internal durable reconsideration record; exact text is immutable and never client-swapped. */
export const PendingMessageSchema = z.object({ id: PendingMessageIdSchema, sender: AgentIdSchema, recipients: z.array(AgentIdSchema).min(1), roomId: RoomIdSchema, text: z.string().min(1).max(4000), bodyHash: z.string().regex(/^[a-f0-9]{64}$/), policyVersion: z.string().min(1).max(80), reasonCode: RelayReasonCodeSchema, createdAt: TimestampSchema, expiresAt: TimestampSchema, status: z.enum(["pending", "delivered", "expired", "cancelled"]) }).strict().refine(p => Date.parse(p.expiresAt) > Date.parse(p.createdAt) && !p.recipients.includes(p.sender) && new Set(p.recipients).size === p.recipients.length, "Pending message requires a future expiry and distinct recipients");
export type PendingMessage = z.infer<typeof PendingMessageSchema>;
/** Confirmation accepts only a stored message ID, never new content. */
export const ConfirmMessagePayloadSchema = z.object({ pendingMessageId: PendingMessageIdSchema }).strict();
export type ConfirmMessagePayload = z.infer<typeof ConfirmMessagePayloadSchema>;
/** Allow permits delivery by the caller; the check alone is not a receipt. */
export const RelayAllowSchema = z.object({ tier: z.literal("allow") }).strict();
export type RelayAllow = z.infer<typeof RelayAllowSchema>;
/** Reconsider delivers nothing until the sender chooses confirm_message for this ID. */
export const RelayReconsiderSchema = z.object({ tier: z.literal("reconsider"), pendingMessageId: PendingMessageIdSchema, reasonCode: RelayReasonCodeSchema }).strict();
export type RelayReconsider = z.infer<typeof RelayReconsiderSchema>;
/** Block has no confirmation path. */
export const RelayBlockSchema = z.object({ tier: z.literal("block"), reasonCode: RelayReasonCodeSchema }).strict();
export type RelayBlock = z.infer<typeof RelayBlockSchema>;
/** Every agent-to-agent text path uses these tiers. */
export const RelayVerdictSchema = z.discriminatedUnion("tier", [RelayAllowSchema, RelayReconsiderSchema, RelayBlockSchema]);
export type RelayVerdict = z.infer<typeof RelayVerdictSchema>;
