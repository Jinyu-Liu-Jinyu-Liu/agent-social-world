import { expect, test, vi } from "vitest";
import { quests } from "../quests";
import { cocreatePacks } from "../../activities/cocreate";
import { knownActivities, places, validatePlaces } from "./registry";

test("place registry validates entries and rejects duplicates", () => {
  expect(places).toHaveLength(15);
  expect(places).toContainEqual(expect.objectContaining({ id: "dressing_room", setting: "indoor" }));
  expect(() => validatePlaces([places[0], places[0]])).toThrow("Duplicate");
  expect(() => validatePlaces([{ ...places[0], setting: "underground" }])).toThrow();
});

test("unknown activities are skipped with a warning", () => {
  const warn = vi.fn();
  expect(knownActivities({ ...places[0], activities: ["firefly-class", "future-game"] }, new Set(["firefly-class"]), warn)).toEqual(["firefly-class"]);
  expect(warn).toHaveBeenCalledOnce();
});

 test("each quest is registered at a unique solo place", () => {
  for (const quest of quests) {
    const matches = places.filter(place => place.activities.includes(quest.id));
    expect(matches).toHaveLength(1);
    expect(matches[0].modes).toContain("solo");
    expect(knownActivities(matches[0], new Set(quests.map(item => item.id)))).toContain(quest.id);
  }
});

test("co-creation packs are registered at their intended places", () => {
  const known = new Set(cocreatePacks.map(pack => pack.id));
  for (const pack of cocreatePacks) {
    const matches = places.filter(place => place.activities.includes(pack.id));
    expect(matches).toHaveLength(1);
    expect(matches[0].id).toBe(pack.id === "paper-airplane" ? "school" : "workshop");
    expect(matches[0].modes).toContain("group");
    expect(knownActivities({ ...matches[0], activities: [pack.id] }, known)).toEqual([pack.id]);
  }
});

 test("arcade games are registered together at an indoor group place", () => {
  const arcade = places.find(place => place.id === "arcade");
  expect(arcade).toMatchObject({ setting: "indoor", modes: ["group"], activities: ["arcade-race", "arcade-stars"] });
});
