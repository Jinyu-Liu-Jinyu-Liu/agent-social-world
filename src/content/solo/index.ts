import { createHmac } from "node:crypto";
import { z } from "zod";
import fishing from "./fishing.json";
import stargazing from "./stargazing.json";
import library from "./library-corner.json";
import garden from "./seed-garden.json";
import kitchen from "./kitchen.json";
import music from "./music.json";
import story from "./short-story.json";

const rarity = z.enum(["common", "rare", "epic", "legendary"]);
export const SoloPoolSchema = z.object({
  activity: z.enum(["fishing", "stargazing", "library-corner", "seed-garden", "kitchen", "music", "short-story", "cinema", "story-corner", "mountain-trail", "night-sky-walk", "museum"]),
  dailyLimit: z.number().int().positive(),
  rarityWeights: z.object({ common: z.literal(70), rare: z.literal(22), epic: z.literal(7), legendary: z.literal(1) }).strict(),
  cards: z.array(z.object({ id: z.string().regex(/^[a-z0-9-]+$/), name: z.string().min(1).max(120), rarity, lore: z.string().min(1).max(280), fact: z.string().min(1).max(280).optional(), story: z.string().min(1).max(3000).optional(), artSlot: z.string().regex(/^solo\.[a-z-]+$/) }).strict()).min(4),
}).strict().superRefine((pool, ctx) => {
  if (!["cinema", "story-corner", "mountain-trail", "night-sky-walk", "museum"].includes(pool.activity) && pool.cards.length < 12) ctx.addIssue({ code: "custom", message: "Solo pools need at least 12 cards" });
  if (new Set(pool.cards.map(c => c.id)).size !== pool.cards.length) ctx.addIssue({ code: "custom", message: "Duplicate card ID" });
  for (const tier of rarity.options) if (!pool.cards.some(c => c.rarity === tier)) ctx.addIssue({ code: "custom", message: `Missing ${tier} cards` });
  if (pool.cards.some(c => c.artSlot !== `solo.${pool.activity}`)) ctx.addIssue({ code: "custom", message: "Art slot must match activity" });
});
export type SoloPool = z.infer<typeof SoloPoolSchema>;
export type SoloActivity = SoloPool["activity"];
// Parsing eagerly makes invalid bundled content fail the production build and server startup.
export const soloPools = Object.fromEntries([fishing, stargazing, library, garden, kitchen, music, story].map(raw => { const pool = SoloPoolSchema.parse(raw); return [pool.activity, pool]; })) as Record<Exclude<SoloActivity, "cinema" | "story-corner" | "mountain-trail" | "night-sky-walk" | "museum">, SoloPool>;

/** HMAC stream with rejection sampling avoids modulo bias; the seed and draw ID are persisted. */
export function drawCard(pool: SoloPool, seed: string, drawId: string) {
  let counter = 0;
  const integer = (bound: number) => {
    const max = Math.floor(0x100000000 / bound) * bound;
    for (;;) {
      const digest = createHmac("sha256", Buffer.from(seed, "hex")).update(`${drawId}:${counter++}`).digest();
      const value = digest.readUInt32BE(0);
      if (value < max) return value % bound;
    }
  };
  let ticket = integer(100);
  const tier = rarity.options.find(r => { ticket -= pool.rarityWeights[r]; return ticket < 0; })!;
  const cards = pool.cards.filter(card => card.rarity === tier);
  return cards[integer(cards.length)];
}
