import { expect, test, vi } from "vitest";
import { knownActivities, places, validatePlaces } from "./registry";

test("place registry validates entries and rejects duplicates", () => {
  expect(places).toHaveLength(9);
  expect(() => validatePlaces([places[0], places[0]])).toThrow("Duplicate");
  expect(() => validatePlaces([{ ...places[0], setting: "underground" }])).toThrow();
});

test("unknown activities are skipped with a warning", () => {
  const warn = vi.fn();
  expect(knownActivities({ ...places[0], activities: ["firefly-class", "future-game"] }, new Set(["firefly-class"]), warn)).toEqual(["firefly-class"]);
  expect(warn).toHaveBeenCalledOnce();
});
