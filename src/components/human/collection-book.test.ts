import { expect, test } from "vitest";
import { HumanHomeSchema } from "../../contracts";
import examples from "../../contracts/fixtures/examples.json";
import { collectionProgress } from "./collection-book";

test("collection progress counts unique cards and only evidenced firsts", () => {
 const home = HumanHomeSchema.parse(structuredClone(examples.HumanHomeSchema));
 home.friends = []; home.journal = [];
 home.soloCards = [
  { id: "star", name: "Star", rarity: "rare", lore: "A star", artSlot: "solo.stargazing", activity: "stargazing", agentId: home.agents[0].agent.id, count: 3 },
  { id: "star", name: "Star", rarity: "rare", lore: "A star", artSlot: "solo.stargazing", activity: "stargazing", agentId: home.agents[0].agent.id, count: 1 },
 ];
 expect(collectionProgress(home)).toEqual({ categories: [{ activity: "stargazing", count: 1 }], friend: false, creation: false, rare: true });
});
