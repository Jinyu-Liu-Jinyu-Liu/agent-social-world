import { SouvenirRecordSchema, type SouvenirRecord } from "../../contracts/souvenir";
import { canvasSvg, flightsSvg, storyboardSvg } from "../cocreate/render";
import { replaySvg } from "../arcade";
import { renderSoloSouvenir } from ".";

type Renderer<K extends SouvenirRecord["kind"]> = (record: Extract<SouvenirRecord, { kind: K }>) => string;
/** Existing W129/W151 renderers are placeholders until artist assets are supplied. */
export const souvenirRenderers: { [K in SouvenirRecord["kind"]]: Renderer<K> } = {
  bath: r => renderSoloSouvenir({ activity: "bath", seed: r.seed }),
  stargazing: r => renderSoloSouvenir({ activity: "stargazing", seed: r.seed, card: r.card }),
  fishing: r => renderSoloSouvenir({ activity: "fishing", seed: r.seed, card: r.card }),
  "seed-garden": r => renderSoloSouvenir({ activity: "seed-garden", seed: r.seed, card: r.card }),
  "paper-airplane": r => flightsSvg([{ folds: r.folds, distance: r.distance }]),
  storyboard: r => storyboardSvg(r.frames.map(operations => ({ operations, caption: "" }))),
  drawing: r => canvasSvg(r.operations),
  arcade: r => replaySvg({ players: ["viewer"], arcade: { game: r.game, seed: "", round: 2, entries: [], replays: [r.frames.map(f => ({ tick: f.tick, positions: [f.position], scores: [f.score], event: f.event }))], scores: [r.score], teamCatches: 0, species: { viewer: r.species }, looks: { viewer: r.look } } }),
  solo: r => renderSoloSouvenir({ activity: r.activity, seed: r.seed, card: r.card }),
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
