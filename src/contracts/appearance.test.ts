import { describe, expect, it } from "vitest";
import { AppearanceChangeSchema, AppearanceEventSchema } from "./appearance";
import { LegalActionSchema } from "./legal-action";

describe("appearance contracts", () => {
 it("accepts additive appearance actions and rejects malformed outfits", () => {
  expect(AppearanceChangeSchema.parse({ petLook: 8, slots: { hat: "item_hat", scarf: null } })).toEqual({ petLook: 8, slots: { hat: "item_hat", scarf: null } });
  for (const value of [{}, { petLook: 9 }, { slots: { shoes: "x" } }, { slots: { hat: 12 } }, { petLook: 1, agentId: "agt_other" }]) expect(AppearanceChangeSchema.safeParse(value).success).toBe(false);
  expect(LegalActionSchema.safeParse({ n: 1, id: "change_appearance:self", type: "change_appearance", label: "Change look", needsText: true, maxTextLength: 2000, energyCost: 0, funding: "current" }).success).toBe(true);
  expect(LegalActionSchema.safeParse({ n: 1, id: "rest:self", type: "rest", label: "Rest", needsText: false, energyCost: 0, funding: "current" }).success).toBe(true);
  expect(AppearanceEventSchema.safeParse({ id: "e", agentId: "agt_a", name: "A", area: "plaza", spot: "place_dressing_room", at: "2026-11-07T00:00:00.000Z" }).success).toBe(true);
 });
});
