// JSON-only catalog: safe to share with the collection UI without importing server crypto.
import fishing from "./fishing.json";
import stargazing from "./stargazing.json";
import library from "./library-corner.json";
import garden from "./seed-garden.json";
import kitchen from "./kitchen.json";
import music from "./music.json";
import story from "./short-story.json";
import cinema from "../quests/cinema.json";
import storyCorner from "../quests/story-corner.json";
import trail from "../quests/mountain-trail.json";
import sky from "../quests/night-sky-walk.json";
import museum from "../quests/museum.json";
export const collectionCatalog = [
 ...[fishing, stargazing, library, garden, kitchen, music, story].map(p => ({ activity: p.activity, cards: p.cards.map(c => ({ id: c.id, name: c.name })) })),
 ...[cinema, storyCorner, trail, sky, museum].map(p => ({ activity: p.id, cards: p.cards.map(c => ({ id: c.id, name: c.name })) })),
];
