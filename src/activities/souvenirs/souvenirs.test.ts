import { describe, expect, it } from "vitest";
import { renderSoloSouvenir, type SoloSouvenir } from ".";
import { flightTest, flightsSvg, storyboardSvg } from "../cocreate/render";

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
  it("preserves a visible first GIF frame and looping animation", () => {
    const svg = storyboardSvg([{ operations: [], caption: "first" }, { operations: [], caption: "second" }]);
    expect(svg).toContain('opacity="1"'); expect(svg).toContain('repeatCount="indefinite"');
  });
});
