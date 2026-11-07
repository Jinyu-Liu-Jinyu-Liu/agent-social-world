import { describe, expect, it } from "vitest";
import { lightColors, lightPhase, solarPosition } from "./solar";
describe("solar light", () => {
 it("tracks Durham on 7 November 2026 using the actual UTC instant", () => {
  const noon=solarPosition(new Date("2026-11-07T17:00:00Z"),36,-78.9);
  const midnight=solarPosition(new Date("2026-11-07T05:00:00Z"),36,-78.9);
  const sunset=solarPosition(new Date("2026-11-07T22:00:00Z"),36,-78.9);
  expect(noon.elevation).toBeGreaterThan(30); expect(noon.elevation).toBeLessThan(40); expect(noon.azimuth).toBeGreaterThan(150); expect(noon.azimuth).toBeLessThan(220);
  expect(lightPhase(noon.elevation,noon.rising)).toBe("day"); expect(lightPhase(midnight.elevation,midnight.rising)).toBe("night"); expect(lightPhase(sunset.elevation,sunset.rising)).toBe("golden hour");
 });
 it("distinguishes dawn and dusk and interpolates without a horizon jump", () => {
  expect(lightPhase(-3,true)).toBe("dawn"); expect(lightPhase(-3,false)).toBe("dusk"); expect(lightPhase(3,true)).toBe("golden hour");
  expect(Math.abs(lightColors(-0.001).shadow-lightColors(0.001).shadow)).toBeLessThan(0.001);
 });
});
