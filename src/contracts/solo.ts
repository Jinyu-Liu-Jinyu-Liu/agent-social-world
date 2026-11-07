import { z } from "zod";
import { AgentIdSchema } from "./ids";
export const SoloCardSchema = z.object({
  id: z.string(), name: z.string(), rarity: z.enum(["common", "rare", "epic", "legendary"]),
  lore: z.string(), story: z.string().optional(), fact: z.string().optional(), artSlot: z.string(),
  activity: z.enum(["fishing", "stargazing", "library-corner", "seed-garden", "kitchen", "music", "short-story", "cinema", "story-corner", "mountain-trail", "night-sky-walk", "museum"]),
}).strict();
export const SoloCollectionCardSchema = SoloCardSchema.extend({ agentId: AgentIdSchema, count: z.number().int().positive() });
