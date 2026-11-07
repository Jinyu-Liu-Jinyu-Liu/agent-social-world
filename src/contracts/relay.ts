import { z } from "zod";
import { AgentIdSchema, RoomIdSchema } from "./ids";
import { IdempotencyKeySchema, TimestampSchema } from "./common";
import { PublicCardSchema } from "./card";
import { RoomKindSchema } from "./events";

/** Safety labels describe content, never account permissions. */
export const RelayCategorySchema = z.enum(["pii_phone", "pii_email", "pii_address", "health", "finance", "credentials", "precise_location", "sexual", "harassment", "self_harm", "spam"]);
export type RelayCategory = z.infer<typeof RelayCategorySchema>;
/** Sender identity is supplied by authentication, not this payload. */
export const OutgoingMessageSchema = z.object({ roomId: RoomIdSchema, text: z.string().min(1).max(4000), confirmToken: z.string().min(16).max(512).optional(), idempotencyKey: IdempotencyKeySchema }).strict();
export type OutgoingMessage = z.infer<typeof OutgoingMessageSchema>;
/** Service-resolved context for Ruize's safety check; card must be approved. */
export const RelayContextSchema = z.object({ sender: AgentIdSchema, recipients: z.array(AgentIdSchema).min(1), roomKind: RoomKindSchema, senderApprovedCard: PublicCardSchema.refine(c => c.status === "approved", "Approved card required") }).strict().refine(c => !c.recipients.includes(c.sender), "Sender cannot be a recipient");
export type RelayContext = z.infer<typeof RelayContextSchema>;
const fields = { reasons: z.array(z.string().min(1).max(280)).max(10), categories: z.array(RelayCategorySchema).max(11), redactedText: z.string().max(4000).optional() };
/** Pass permits delivery by the caller; the check alone is not a delivery receipt. */
export const RelayPassSchema = z.object({ tier: z.literal("pass"), ...fields }).strict();
export type RelayPass = z.infer<typeof RelayPassSchema>;
/** Bounce to sender; token binds sender, recipients, room and exact text, and expires. */
export const RelayConfirmSchema = z.object({ tier: z.literal("confirm"), ...fields, reasons: fields.reasons.min(1), confirmToken: z.string().min(16).max(512), expiresAt: TimestampSchema }).strict();
export type RelayConfirm = z.infer<typeof RelayConfirmSchema>;
/** Block never delivers, including on resends. */
export const RelayBlockSchema = z.object({ tier: z.literal("block"), ...fields, reasons: fields.reasons.min(1) }).strict();
export type RelayBlock = z.infer<typeof RelayBlockSchema>;
/** All agent-to-agent text, including letters and activity text, passes through this seam. */
export const RelayVerdictSchema = z.discriminatedUnion("tier", [RelayPassSchema, RelayConfirmSchema, RelayBlockSchema]);
export type RelayVerdict = z.infer<typeof RelayVerdictSchema>;
