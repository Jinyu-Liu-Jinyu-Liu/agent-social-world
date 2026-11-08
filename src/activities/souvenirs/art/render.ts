import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SpeciesSchema } from "../../../contracts/accounts";
import { PET_BY_SPECIES } from "../../../contracts/pets";
import type { SouvenirRecord } from "../../../contracts/souvenir";
import { drawArcade } from "./arcade";
import { drawLibrary, drawStory } from "./books";
import { drawDoodle, drawFrame, drawReel } from "./doodle";
import { drawFishing } from "./fishing";
import { drawFlight } from "./flight";
import { MAT, postcard, type Rarity } from "./frame";
import { drawGarden, type Growth } from "./garden";
import { drawKitchen } from "./kitchen";
import { drawMusic } from "./music";
import { drawBath, drawPlace } from "./places";
import { pictureSvg, pixelImage, pngHref, svgDocument, type Art } from "./pixel";
import { drawNightWalk, drawStargazing, type Weather } from "./sky";

/** Square keepsakes keep the contract's 100-unit viewBox; 120 grid pixels show 2:1 at 240 CSS pixels. */
const VIEW = 100, GRID = 120, PLANE_VIEW_H = 130;
/** Stay comfortably under the existing 20,000-character artifact limit. */
const MAX_SVG_LENGTH = 19_000;
/** Same pace as the arcade's own replay: 12 ticks at 0.35 seconds. */
const REPLAY_SECONDS = 4.2;

const square = (art: Art, label: string) => pictureSvg(art, label, VIEW, VIEW);
export function renderBath(seed: string): string { return square(postcard(drawBath(seed), "common", seed), "A keepsake from a warm bath"); }
export function renderStargazing(seed: string, cardId: string, rarity: Rarity, weather?: { kind: Weather; localHour: number }): string {
  return square(postcard(drawStargazing({ cardId, seed, hour: weather?.localHour, weather: weather?.kind }), rarity, seed), "A keepsake of the night sky");
}
export function renderFishing(seed: string, fishCaught: string, rarity: Rarity): string { return square(postcard(drawFishing(fishCaught, seed), rarity, seed), "A keepsake of the fish that was caught"); }
export function renderGarden(seed: string, cardId: string, rarity: Rarity, growth: Growth): string { return square(postcard(drawGarden(cardId, growth, seed), rarity, seed), "A keepsake from the seed garden"); }
export function renderFlight(seed: string, folds: Parameters<typeof drawFlight>[0], distance: number): string {
  // The distance stays machine-readable in the label; no text is drawn on the image.
  return pictureSvg(postcard(drawFlight(folds, distance, seed), "common", seed), `Paper airplane flight, ${distance} m (simulation)`, VIEW, PLANE_VIEW_H);
}
export function renderDrawing(operations: Parameters<typeof drawDoodle>[0]): string { return square(postcard(drawDoodle(operations), "common", "drawing"), "A drawing the viewer made"); }
export function renderStoryboard(frames: readonly Parameters<typeof drawFrame>[0][]): string {
  const pictures = frames.map(drawFrame), base = postcard(drawReel(pictures), "common", "storyboard"), baseHref = pngHref(base), x = MAT.side + 3, y = MAT.top + 1;
  const hrefs = pictures.map(pngHref);
  // Discrete opacity gives a looping slideshow that also runs inside image elements.
  const compose = (count: number) => {
    const shown = hrefs.slice(0, count), seconds = shown.length * 1.2;
    const layers = shown.map((href, i) => {
      const values = shown.map((_, n) => (n === i ? 1 : 0)).concat(i === 0 ? 1 : 0).join(";"), times = Array.from({ length: shown.length + 1 }, (_, n) => n / shown.length).join(";");
      return shown.length === 1 ? pixelImage(href, x, y, 100, 100) : `<g opacity="${i === 0 ? 1 : 0}"><animate attributeName="opacity" values="${values}" keyTimes="${times}" calcMode="discrete" dur="${seconds}s" repeatCount="indefinite"/>${pixelImage(href, x, y, 100, 100)}</g>`;
    }).join("");
    return svgDocument(base.w, base.h, "A flipbook the viewer drew", pixelImage(baseHref, 0, 0, base.w, base.h) + layers);
  };
  let svg = compose(hrefs.length);
  // An extreme flipbook drops its last animation layers; the static strip still shows every frame.
  for (let count = hrefs.length - 1; svg.length > MAX_SVG_LENGTH && count >= 1; count--) svg = compose(count);
  return svg;
}
const sprite = (index: number) => readFileSync(join(process.cwd(), "public/assets/penny-demo/assets/arcade", `pet-${index}.png`)).toString("base64");
export function renderArcade(record: Extract<SouvenirRecord, { kind: "arcade" }>): string {
  const { art, spritePath } = drawArcade({ game: record.game, score: record.score, frames: record.frames });
  const species = SpeciesSchema.safeParse(record.species), skin = record.look !== null ? record.look : species.success ? PET_BY_SPECIES[species.data] : 0;
  const unit = VIEW / GRID, framed = postcard(art, "common", record.game), end = spritePath[spritePath.length - 1];
  const toX = (x: number) => ((x + MAT.side) * unit).toFixed(2), toY = (y: number) => ((y + MAT.top) * unit).toFixed(2);
  // The pet replays its recorded ticks; a viewer without animation sees the finishing position.
  const replay = spritePath.length > 1 ? `<animate attributeName="x" values="${spritePath.map(p => toX(p.x)).join(";")}" dur="${REPLAY_SECONDS}s" repeatCount="indefinite"/><animate attributeName="y" values="${spritePath.map(p => toY(p.y)).join(";")}" dur="${REPLAY_SECONDS}s" calcMode="discrete" repeatCount="indefinite"/>` : "";
  return svgDocument(VIEW, VIEW, "A keepsake from the arcade", pixelImage(pngHref(framed), 0, 0, VIEW, VIEW) + pixelImage(`data:image/png;base64,${sprite(skin)}`, Number(toX(end.x)), Number(toY(end.y)), 48 * unit, 36 * unit, replay));
}
export function renderSolo(activity: Extract<SouvenirRecord, { kind: "solo" }>["activity"], seed: string, cardId: string, rarity: Rarity): string {
  const label = `A keepsake from the ${activity.replaceAll("-", " ")}`;
  switch (activity) {
    case "library-corner": return square(postcard(drawLibrary(cardId, seed), rarity, seed), label);
    case "short-story": return square(postcard(drawStory(cardId), rarity, seed), label);
    case "kitchen": return square(postcard(drawKitchen(cardId, seed), rarity, seed), label);
    case "music": return square(postcard(drawMusic(cardId, seed), rarity, seed), label);
    case "night-sky-walk": return square(postcard(drawNightWalk(cardId, seed), rarity, seed), label);
    default: return square(postcard(drawPlace(activity, cardId, seed), rarity, seed), label);
  }
}
