import { z } from "zod";
export const DailyBoardSchema = z.array(z.object({ id: z.string(), name: z.string(), resetsAt: z.iso.datetime(), timezone: z.string(), goals: z.array(z.object({ goal: z.enum(["explore", "create", "story"]), reward: z.enum(["badge", "sticker"]), earned: z.boolean() }).strict()).length(3) }).strict());
