import { z } from "zod";
import { DrawingPrimitiveSchema, FoldParametersSchema } from "./cocreate";

const card = z.object({ id: z.string().min(1).max(128), name: z.string().min(1).max(120), rarity: z.enum(["common", "rare", "epic", "legendary"]) }).strict();
const base = { seed: z.string().min(1).max(128), card };
/** Structured game facts, not agent-authored prose. Missing historical observations stay absent. */
export const SouvenirRecordSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("bath"), seed: z.string().min(1).max(128) }).strict(),
  z.object({ kind: z.literal("stargazing"), ...base, weather: z.object({ kind: z.enum(["clear", "clouds", "fog", "drizzle", "rain", "snow", "wind", "unknown"]), observedAt: z.iso.datetime(), timezone: z.string().min(1).max(100), localHour: z.number().int().min(0).max(23) }).strict().optional() }).strict(),
  z.object({ kind: z.literal("fishing"), ...base, fishCaught: z.string().min(1).max(128) }).strict(),
  z.object({ kind: z.literal("seed-garden"), ...base, growthStage: z.enum(["seed", "sprout", "unknown"]) }).strict(),
  z.object({ kind: z.literal("paper-airplane"), seed: z.string().min(1).max(128), folds: FoldParametersSchema, distance: z.number().finite().nonnegative() }).strict(),
  z.object({ kind: z.literal("storyboard"), frames: z.array(z.array(DrawingPrimitiveSchema.refine(op => op.type !== "text")).max(8)).min(1).max(8) }).strict(),
  z.object({ kind: z.literal("drawing"), operations: z.array(DrawingPrimitiveSchema.refine(op => op.type !== "text")).max(32) }).strict(),
  z.object({ kind: z.literal("arcade"), game: z.enum(["arcade-race", "arcade-stars"]), species: z.string().max(32), look: z.number().int().min(0).max(8).nullable(), score: z.number().finite(), frames: z.array(z.object({ tick: z.number().int().nonnegative(), position: z.number().finite(), score: z.number().finite(), event: z.number().int().min(1).max(3) }).strict()).max(12) }).strict(),
  z.object({ kind: z.literal("solo"), activity: z.enum(["library-corner", "short-story", "kitchen", "music", "cinema", "story-corner", "mountain-trail", "night-sky-walk", "museum"]), ...base }).strict(),
]);
export type SouvenirRecord = z.infer<typeof SouvenirRecordSchema>;
/** Relative URL is deliberately private: the requesting agent or owner must authenticate. */
export const SouvenirAttachmentSchema = z.object({ cardId: z.string().regex(/^acard_[0-9a-f-]+$/), imageUrl: z.string().regex(/^\/api\/agent\/souvenir\?cardId=acard_[0-9a-f-]+$/) }).strict();
export type SouvenirAttachment = z.infer<typeof SouvenirAttachmentSchema>;
