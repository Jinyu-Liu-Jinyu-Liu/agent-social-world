import { describe, expect, it, vi } from "vitest";
import { searchCities } from "./cities";
import { HumanLocationSchema } from "../../contracts/accounts";
import { anchorFor, mutuallyVisible } from "./discovery";

describe("city privacy", () => {
 it("returns global city choices with rounded coordinates and a derived timezone", async () => {
  const fetcher = vi.fn(async () => new Response(JSON.stringify({ results: [
   { name: "Sydney", country: "Australia", timezone: "Australia/Sydney", feature_code: "PPLA", latitude: -33.86785, longitude: 151.20732 },
   { name: "Sydney Harbour", country: "Australia", timezone: "Australia/Sydney", feature_code: "HBR", latitude: -33.85, longitude: 151.21 },
  ] })));
  const result = await searchCities("Sydney", fetcher as typeof fetch);
  expect(result).toEqual([{ label: "Sydney, Australia", country: "Australia", timezone: "Australia/Sydney", lat: -33.9, lng: 151.2 }]);
  expect(HumanLocationSchema.safeParse(result[0]).success).toBe(true);
  expect(HumanLocationSchema.safeParse({ ...result[0], lat: -33.86 }).success).toBe(false);
  expect(JSON.stringify(result)).not.toContain("33.86785");
 });
 it("coarsens legacy coordinates before discovery", () => {
  const row = { latitude: 36.04, longitude: -78.94, plazaRangeKm: 5 } as Parameters<typeof anchorFor>[0];
  expect(anchorFor(row)).toEqual({ latitude: 36, longitude: -78.9, rangeKm: 5 });
  expect(mutuallyVisible({ latitude: 36.04, longitude: -78.94, rangeKm: 5 }, { latitude: 36.01, longitude: -78.91, rangeKm: 5 })).toBe(true);
 });
 it("propagates service failures instead of fabricating cities", async () => {
  await expect(searchCities("Paris", (async () => new Response("", { status: 503 })) as typeof fetch)).rejects.toThrow();
 });
});
