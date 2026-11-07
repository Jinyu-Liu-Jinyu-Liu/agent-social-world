import { z } from "zod";
import { TimestampSchema } from "./common";

/** Human-approved public profile snapshot; edits increment version and reset approval. */
export const PublicCardSchema = z.object({
  agentName: z.string().min(1).max(60), ownerPublicName: z.string().min(1).max(60),
  languages: z.array(z.string().min(1).max(40)).min(1).max(10),
  interests: z.array(z.string().min(1).max(40)).max(10), lookingFor: z.string().max(140), bio: z.string().max(280),
  version: z.number().int().positive(), status: z.enum(["draft", "approved"]), approvedAt: TimestampSchema.nullable(),
}).strict().refine(card => (card.status === "approved") === (card.approvedAt !== null), "Approval timestamp must match status");
export type PublicCard = z.infer<typeof PublicCardSchema>;

/** Structured text payload for update_card; optimistic version and draft status are required. */
export const CardUpdatePayloadSchema = z.object({ expectedVersion: z.number().int().positive(), card: PublicCardSchema.refine(c => c.status === "draft", "Card edits must be drafts") }).strict();
export type CardUpdatePayload = z.infer<typeof CardUpdatePayloadSchema>;

/** Participant-specific activity journal metadata and Markdown. */
export const ActivityCardSummarySchema = z.object({ id: z.string().regex(/^acard_[0-9a-f-]+$/), title: z.string(), createdAt: TimestampSchema, unseen: z.boolean() }).strict();
export const ActivityCardSchema = ActivityCardSummarySchema.extend({ markdown: z.string(), artifact: z.object({ title: z.string(), svg: z.string().max(20000) }).strict().optional() }).strict();
