import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { drawCard, soloPools, SoloPoolSchema } from "./index";

describe("solo card pools", () => {
  it("validate all seven pools and reject missing tiers and duplicate cards", () => {
    expect(Object.values(soloPools)).toHaveLength(7);
    for (const pool of Object.values(soloPools)) {
      expect(pool.cards.length).toBeGreaterThanOrEqual(12);
      expect(SoloPoolSchema.safeParse({ ...pool, cards: [...pool.cards, pool.cards[0]] }).success).toBe(false);
      expect(SoloPoolSchema.safeParse({ ...pool, cards: pool.cards.filter(c => c.rarity !== "legendary") }).success).toBe(false);
    }
  });
  it("reproduces a seeded draw and reaches the stated distribution", () => {
    const pool = soloPools.fishing;
    const counts = { common: 0, rare: 0, epic: 0, legendary: 0 };
    for (let i = 0; i < 20000; i++) {
      const seed = createHash("sha256").update(String(i)).digest("hex");
      const card = drawCard(pool, seed, `draw-${i}`);
      expect(drawCard(pool, seed, `draw-${i}`)).toEqual(card);
      counts[card.rarity]++;
    }
    for (const tier of Object.keys(counts) as (keyof typeof counts)[]) expect(Math.abs(counts[tier] / 20000 - pool.rarityWeights[tier] / 100)).toBeLessThan(0.015);
  });
});
