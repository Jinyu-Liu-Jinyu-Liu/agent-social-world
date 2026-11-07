import cinema from "./cinema.json";
import story from "./story-corner.json";
import trail from "./mountain-trail.json";
import sky from "./night-sky-walk.json";
import museum from "./museum.json";
import { SoloPoolSchema } from "../solo";

export const quests = [cinema, story, trail, sky, museum] as const;
export type QuestId = typeof quests[number]["id"];
export function questPool(id: QuestId) {
  const quest = quests.find(q => q.id === id)!;
  const tiers = ["common", "rare", "epic", "legendary"] as const;
  return SoloPoolSchema.parse({ activity: id, dailyLimit: 12, rarityWeights: { common: 70, rare: 22, epic: 7, legendary: 1 }, cards: quest.cards.map((card, index) => ({ id: card.id, name: card.name, rarity: tiers[index], lore: card.text, artSlot: `solo.${id}` })) });
}
export function questConfig(id: string) { return quests.find(q => q.id === id); }
