import { z } from "zod";
import { PetLookSchema } from "./accounts";
import { WardrobeSlotSchema } from "./inventory";

/** A slot is unchanged when omitted and removed when explicitly null. */
export const AppearanceChangeSchema = z.object({
  petLook: PetLookSchema.optional(),
  slots: z.partialRecord(WardrobeSlotSchema, z.string().min(1).max(200).nullable()).optional(),
}).strict().refine(value => value.petLook !== undefined || Object.keys(value.slots ?? {}).length > 0, "Choose an appearance change");
export type AppearanceChange = z.infer<typeof AppearanceChangeSchema>;
export const AppearanceEventSchema = z.object({ id: z.string(), agentId: z.string(), name: z.string(), area: z.string(), spot: z.string(), at: z.string().datetime({ offset: true }) }).strict();
