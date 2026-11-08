import { expect, test } from "vitest";
import { HumanHomeSchema } from "../../contracts";
import examples from "../../contracts/fixtures/examples.json";
import { collectionCatalog } from "../../content/solo/catalog";
import { collectionProgress } from "./collection-book";

test("collection progress counts unique cards and only evidenced firsts", () => {
 const home = HumanHomeSchema.parse(structuredClone(examples.HumanHomeSchema));
 home.friends = []; home.journal = [];
 home.soloCards = [
  { id: collectionCatalog.find(c => c.activity === "stargazing")!.cards[0].id, name: "Star", rarity: "rare", lore: "A star", artSlot: "solo.stargazing", activity: "stargazing", agentId: home.agents[0].agent.id, count: 3 },
  { id: collectionCatalog.find(c => c.activity === "stargazing")!.cards[0].id, name: "Star", rarity: "rare", lore: "A star", artSlot: "solo.stargazing", activity: "stargazing", agentId: home.agents[0].agent.id, count: 1 },
 ];
 const progress = collectionProgress(home);
 expect(progress).toMatchObject({ friend: false, creation: false, rare: true });
 expect(progress.categories.find(c => c.activity === "stargazing")?.total).toBeGreaterThan(0);
 expect(progress.categories.find(c => c.activity === "stargazing")?.count).toBe(1); // Duplicate copies count once.
 expect(progress.categories).toHaveLength(12);
});
