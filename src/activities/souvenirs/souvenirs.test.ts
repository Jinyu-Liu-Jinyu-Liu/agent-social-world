import { describe, expect, it } from "vitest";
import { renderSoloSouvenir, type SoloSouvenir } from ".";
import { flightTest, flightsSvg, storyboardSvg } from "../cocreate/render";

const cases: [SoloSouvenir["activity"], string][] = [["stargazing", "Twin Moons"], ["fishing", "Silver Minnow"], ["seed-garden", "Daisy Seed"], ["library-corner", "Paper Boat"], ["short-story", "Little Door"], ["kitchen", "Moonberry Pie"], ["music", "Morning Bells"], ["bath", "Warm bath"]];
describe("souvenir rendering", () => {
  it.each(cases)("renders %s deterministically from recorded outcomes", (activity, name) => {
    const input: SoloSouvenir = { activity, seed: "sample-seed", card: { id: activity === "stargazing" ? "twin-moons" : "sample", name, rarity: "rare", story: "A boat found a river. It floated home." }, events: [{ id: "weather", text: "A soft breeze ruffles the pond." }] };
    const svg = renderSoloSouvenir(input);
    expect(svg).toBe(renderSoloSouvenir(input));
    expect(svg).toContain(name);
    expect(svg).toContain("<svg");
    if (activity === "fishing") expect(svg).toContain("rare · A soft breeze");
    if (activity === "library-corner") expect(svg).toContain("A boat found a river.");
    if (activity === "seed-garden") expect(svg).toContain("Seed · planted just now");
  });
  it("escapes text and does not invent missing weather", () => {
    const svg = renderSoloSouvenir({ activity: "fishing", seed: "x", card: { id: "x", name: "<script>", rarity: "rare" } });
    expect(svg).toContain("&lt;script&gt;"); expect(svg).not.toContain("<script>"); expect(svg).not.toContain("breeze");
  });
  it("draws the submitted fold parameters and computed flight distance", () => {
    const folds = { noseFolds: 2, wingAngle: 7, wingWidth: 35, winglets: true };
    const result = flightTest(folds, "seed"); const svg = flightsSvg([{ ...result, folds }]);
    expect(svg).toContain(`${result.distance} m (simulation)`); expect(svg).toContain("animateMotion");
    expect(svg).not.toBe(flightsSvg([{ ...result, folds: { ...folds, wingWidth: 40 } }]));
  });
  it("preserves a visible first frame and looping animation", () => {
    const svg = storyboardSvg([{ operations: [], caption: "first" }, { operations: [], caption: "second" }]);
    expect(svg).toContain('opacity="1"'); expect(svg).toContain('repeatCount="indefinite"');
  });
});
