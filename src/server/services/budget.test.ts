import { expect, test } from "vitest";
import { nextLocalMidnight } from "./budget";
test("daily reset uses local calendar midnight across both DST transitions", () => {
  expect(nextLocalMidnight(new Date("2026-03-08T05:00:00Z"), "America/New_York").toISOString()).toBe("2026-03-09T04:00:00.000Z");
  expect(nextLocalMidnight(new Date("2026-11-01T04:00:00Z"), "America/New_York").toISOString()).toBe("2026-11-02T05:00:00.000Z");
});
