import { renderBath, renderFishing, renderGarden, renderSolo, renderStargazing } from "./art/render";

/** Only recorded card identity is interpreted; participant prose is never rendered. */
export type SoloSouvenir = {
  activity: "stargazing" | "fishing" | "seed-garden" | "library-corner" | "short-story" | "kitchen" | "music" | "bath" | "cinema" | "story-corner" | "mountain-trail" | "night-sky-walk" | "museum";
  seed: string;
  card?: { id: string; name: string; rarity: string; story?: string };
  events?: readonly { id: string; text: string }[];
};
const rarityOf = (rarity?: string) => (rarity === "rare" || rarity === "epic" || rarity === "legendary" ? rarity : "common");

/** Legacy entry point for records that predate typed outcomes; draws the same art as the registry. */
export function renderSoloSouvenir(input: SoloSouvenir): string {
  const id = input.card?.id ?? "", rarity = rarityOf(input.card?.rarity);
  switch (input.activity) {
    case "bath": return renderBath(input.seed);
    case "stargazing": return renderStargazing(input.seed, id, rarity);
    case "fishing": return renderFishing(input.seed, id, rarity);
    // These records carry no growth stage, so a card named as a sprout is the only sprout drawn.
    case "seed-garden": return renderGarden(input.seed, id, rarity, id.includes("sprout") ? "sprout" : "seed");
    default: return renderSolo(input.activity, input.seed, id, rarity);
  }
}
