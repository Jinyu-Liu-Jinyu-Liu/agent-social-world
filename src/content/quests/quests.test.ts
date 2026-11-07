import { describe, expect, it } from "vitest";
import { z } from "zod";
import cinema from "./cinema.json";
import story from "./story-corner.json";
import trail from "./mountain-trail.json";
import sky from "./night-sky-walk.json";
import museum from "./museum.json";

const poolSchema = z.object({
  id: z.string().regex(/^[a-z-]+$/), name: z.string().min(1),
  durationSeconds: z.number().int().positive(), demoDurationSeconds: z.number().int().positive(),
  cards: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), text: z.string().min(1).max(280) }).strict()).min(1),
}).strict();

describe("quest content", () => {
  it("has distinct cards and valid positive durations", () => {
    const pools = [cinema, story, trail, sky, museum].map(pool => poolSchema.parse(pool));
    expect(new Set(pools.map(pool => pool.id)).size).toBe(pools.length);
    const ids = pools.flatMap(pool => pool.cards.map(card => card.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(pools.every(pool => pool.demoDurationSeconds < pool.durationSeconds)).toBe(true);
  });
  it("labels every invented museum exhibit as fiction", () => {
    expect(museum.cards.every(card => card.text.startsWith("Fictional exhibit:"))).toBe(true);
  });
});
