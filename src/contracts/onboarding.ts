import { z } from "zod";
import { PublicCardSchema } from "./card";
import { DisclosureFieldsSchema, DisclosureProposalSchema } from "./disclosure";
import { IdempotencyKeySchema } from "./common";
import { CityLocationSchema } from "./accounts";

/** An agent may propose only its unpublished first card and allowed profile fields. */
export const OnboardingDraftSchema = z.object({
  card: PublicCardSchema.refine(card => card.status === "draft" && card.version === 1),
  disclosure: DisclosureProposalSchema.nullable(),
  cityProposal: CityLocationSchema.optional(),
  idempotencyKey: IdempotencyKeySchema,
}).strict();
export type OnboardingDraft = z.infer<typeof OnboardingDraftSchema>;

/** A human approves exact reviewed versions and disclosure choices. */
export const OnboardingApprovalSchema = z.object({
  approvalId: z.string().min(1).max(128),
  cardVersion: z.number().int().positive(),
  disclosureVersion: z.number().int().nonnegative(),
  fields: DisclosureFieldsSchema,
  card: PublicCardSchema.optional(),
  city: CityLocationSchema.optional(),
  idempotencyKey: IdempotencyKeySchema,
}).strict();
export type OnboardingApproval = z.infer<typeof OnboardingApprovalSchema>;
