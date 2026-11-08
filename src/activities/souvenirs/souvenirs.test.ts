import { describe, expect, it } from "vitest";
import { renderSoloSouvenir, type SoloSouvenir } from ".";
import { flightTest, flightsSvg, storyboardSvg } from "../cocreate/render";
import type { SouvenirRecord } from "../../contracts/souvenir";
import { renderSouvenir } from "./registry";

const cases: [SoloSouvenir["activity"], string][] = [["stargazing", "twin-moons"], ["fishing", "silver-minnow"], ["seed-garden", "mint-sprout"], ["library-corner", "paper-boat"], ["short-story", "little-door"], ["kitchen", "moonberry-pie"], ["music", "morning-bells"], ["bath", "bath"]];
describe("souvenir rendering", () => {
  it.each(cases)("renders %s deterministically without private text", (activity, id) => {
    const input: SoloSouvenir = { activity, seed: "sample-seed", card: { id, name: "PRIVATE_NAME", rarity: "epic", story: "PRIVATE_STORY" }, events: [{ id: "weather", text: "PRIVATE_EVENT" }] };
    const svg = renderSoloSouvenir(input);
    expect(svg).toBe(renderSoloSouvenir(input));
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).not.toContain("PRIVATE_");
  });
  it("snapshots recorded Twin Moons, fish and garden outcomes", () => {
    for (const [activity, id] of cases.slice(0, 3)) {
      expect(renderSoloSouvenir({ activity, seed: "draw-example", card: { id, name: id, rarity: "epic" } })).toMatchSnapshot(id);
    }
  });
  it("never invents twin moons from rarity or seed", () => {
    const base = { activity: "stargazing" as const, seed: "draw-example", card: { id: "evening-star", name: "Evening Star", rarity: "epic" } };
    const twin = renderSoloSouvenir({ ...base, card: { ...base.card, id: "twin-moons" } });
    expect(twin).not.toBe(renderSoloSouvenir(base));
  });
  it("draws submitted fold parameters and computed flight distance", () => {
    const folds = { noseFolds: 2, wingAngle: 7, wingWidth: 35, winglets: true };
    const result = flightTest(folds, "seed"); const svg = flightsSvg([{ ...result, folds }]);
    expect(svg).toContain(`${result.distance} m (simulation)`); expect(svg).toContain("animateMotion");
    expect(svg).not.toBe(flightsSvg([{ ...result, folds: { ...folds, wingWidth: 40 } }]));
  });
  it("draws every recorded outcome kind as a safe, stable keepsake under the size limit", () => {
    const card = { id: "twin-moons", name: "PRIVATE_NAME", rarity: "epic" as const };
    const circle = { type: "circle" as const, cx: 40, cy: 40, r: 10, color: "#263238" as const, fill: "#e85d75" as const };
    const frames = Array.from({ length: 12 }, (_, tick) => ({ tick, position: tick % 3 + 1, score: tick * 3, event: (tick % 3) + 1 }));
    const records: SouvenirRecord[] = [
      { kind: "bath", seed: "bath-seed" },
      { kind: "stargazing", seed: "sky", card, weather: { kind: "snow", observedAt: "2026-11-08T03:00:00.000Z", timezone: "UTC", localHour: 21 } },
      { kind: "stargazing", seed: "old-sky", card },
      { kind: "fishing", seed: "lake", card: { ...card, id: "star-koi" }, fishCaught: "star-koi" },
      { kind: "seed-garden", seed: "pot", card: { ...card, id: "mint-sprout" }, growthStage: "unknown" },
      { kind: "paper-airplane", seed: "fold", folds: { noseFolds: 2, wingAngle: 7, wingWidth: 35, winglets: true }, distance: 12.3 },
      { kind: "storyboard", frames: Array.from({ length: 8 }, () => Array.from({ length: 8 }, (_, i) => ({ ...circle, cx: 12 + i * 10 }))) },
      { kind: "drawing", operations: [circle] },
      { kind: "arcade", game: "arcade-stars", species: "cat", look: 3, score: 24, frames },
      { kind: "arcade", game: "arcade-race", species: "unknown", look: null, score: 5, frames: [] },
      { kind: "solo", activity: "museum", seed: "m", card: { ...card, id: "museum-3" } },
      { kind: "solo", activity: "cinema", seed: "c", card: { ...card, id: "not-in-the-pool" } },
    ];
    for (const record of records) {
      const svg = renderSouvenir(record);
      expect(svg).toBe(renderSouvenir(record));
      expect(svg.length).toBeLessThan(20000);
      expect(svg).toContain('shape-rendering="crispEdges"');
      expect(svg).not.toMatch(/<script|<text|foreignObject|PRIVATE_|https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
    }
  });
  it("keeps recorded facts apart: rarity decorates only, weather and growth change the picture", () => {
    const base = { kind: "stargazing" as const, seed: "same", card: { id: "evening-star", name: "Evening Star", rarity: "common" as const } };
    const weather = { kind: "snow" as const, observedAt: "2026-11-08T03:00:00.000Z", timezone: "UTC", localHour: 21 };
    expect(renderSouvenir({ ...base, weather })).not.toBe(renderSouvenir(base));
    const pot = { kind: "seed-garden" as const, seed: "same", card: { id: "mint-sprout", name: "Mint Sprout", rarity: "common" as const } };
    expect(renderSouvenir({ ...pot, growthStage: "seed" })).not.toBe(renderSouvenir({ ...pot, growthStage: "sprout" }));
    expect(renderSouvenir({ ...pot, growthStage: "unknown" })).not.toBe(renderSouvenir({ ...pot, growthStage: "sprout" }));
  });
  it("preserves a visible first GIF frame and looping animation", () => {
    const svg = storyboardSvg([{ operations: [], caption: "first" }, { operations: [], caption: "second" }]);
    expect(svg).toContain('opacity="1"'); expect(svg).toContain('repeatCount="indefinite"');
  });
});
