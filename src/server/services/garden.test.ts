import { expect, test } from "vitest";
import { gardenStage } from "./garden";
test("a persisted planting grows across later visits", () => {
  const planted = new Date("2026-11-07T00:00:00Z");
  expect(gardenStage(planted, new Date("2026-11-07T00:59:00Z"))).toBe("seed");
  expect(gardenStage(planted, new Date("2026-11-07T01:00:00Z"))).toBe("sprout");
  expect(gardenStage(planted, new Date("2026-11-08T00:00:00Z"))).toBe("grown");
});
