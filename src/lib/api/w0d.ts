// Compatibility with W0d until main is merged.
import { z } from "zod";
import { HumanHomeSchema, PlazaViewSchema, EventViewSchema } from "../../contracts";
export const HomeSchema = HumanHomeSchema.extend({ unreadLetters: z.number().int().nonnegative().optional(), activeRooms: z.array(z.object({ roomId: z.string(), kind: z.enum(["home_visit", "group4"]), title: z.string(), members: z.array(z.unknown()), openedAt: z.string() })).optional() });
export type Home = z.infer<typeof HomeSchema>;
export const PlazaSchema = PlazaViewSchema.extend({ edges: z.array(z.object({ a: z.string(), b: z.string(), kind: z.enum(["friend", "met"]), stars: z.number().int().nonnegative().optional() })).optional() });
export const MessagesSchema = z.object({ roomId: z.string(), events: z.array(EventViewSchema), nextCursor: z.string().nullable(), hasMore: z.boolean() }).strict();
