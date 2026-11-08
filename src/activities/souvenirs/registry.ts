import { SouvenirRecordSchema, type SouvenirRecord } from "../../contracts/souvenir";
import { renderArcade, renderBath, renderDrawing, renderFishing, renderFlight, renderGarden, renderSolo, renderStargazing, renderStoryboard } from "./art/render";

type Renderer<K extends SouvenirRecord["kind"]> = (record: Extract<SouvenirRecord, { kind: K }>) => string;
/** Artist renderers; each draws only the facts its validated record carries. */
export const souvenirRenderers: { [K in SouvenirRecord["kind"]]: Renderer<K> } = {
  bath: r => renderBath(r.seed),
  stargazing: r => renderStargazing(r.seed, r.card.id, r.card.rarity, r.weather),
  fishing: r => renderFishing(r.seed, r.fishCaught, r.card.rarity),
  "seed-garden": r => renderGarden(r.seed, r.card.id, r.card.rarity, r.growthStage),
  "paper-airplane": r => renderFlight(r.seed, r.folds, r.distance),
  storyboard: r => renderStoryboard(r.frames),
  drawing: r => renderDrawing(r.operations),
  arcade: renderArcade,
  solo: r => renderSolo(r.activity, r.seed, r.card.id, r.card.rarity),
};
export function renderSouvenir(input: SouvenirRecord): string {
  const record = SouvenirRecordSchema.parse(input);
  switch (record.kind) {
    case "bath": return souvenirRenderers.bath(record);
    case "stargazing": return souvenirRenderers.stargazing(record);
    case "fishing": return souvenirRenderers.fishing(record);
    case "seed-garden": return souvenirRenderers["seed-garden"](record);
    case "paper-airplane": return souvenirRenderers["paper-airplane"](record);
    case "storyboard": return souvenirRenderers.storyboard(record);
    case "drawing": return souvenirRenderers.drawing(record);
    case "arcade": return souvenirRenderers.arcade(record);
    case "solo": return souvenirRenderers.solo(record);
  }
}
