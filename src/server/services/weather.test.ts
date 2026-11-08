import { describe, expect, it, vi } from "vitest";
import { canStargaze, createWeatherService, localHour, localSeason, weatherKind, weatherLine } from "./weather";

const durham = { label: "Durham, NC", lat: 36, lng: -78.9 };
const raleigh = { label: "Raleigh, NC", lat: 35.8, lng: -78.6 };
const data = { current: { temperature_2m: 12, weather_code: 51, wind_speed_10m: 5 }, daily: { sunrise: ["yesterday", "2026-11-07T06:40"], sunset: ["yesterday", "2026-11-07T17:20"], temperature_2m_max: [14, 15], temperature_2m_min: [3, 4], precipitation_sum: [0, 2] } };
describe("regional weather", () => {
 it("uses city-derived zones and opposite hemisphere seasons across local date boundaries", () => {
  const instant = new Date("2026-03-01T02:00:00Z");
  expect(localHour(instant, "America/New_York")).toBe(21);
  expect(localSeason(instant, "America/New_York", "north")).toBe("winter");
  expect(localSeason(instant, "America/New_York", "south")).toBe("summer");
 });
 it("caches by city for twenty minutes and sends only fixed coarse city centres", async () => {
  let now = 0; const fetcher = vi.fn(async (_url: string | URL | Request) => new Response(JSON.stringify(data)));
  const get = createWeatherService(fetcher as typeof fetch, () => now);
  const a = await get({ ...durham, lat: 36.04, lng: -78.94 }, "America/New_York"); await get(durham, "America/New_York");
  expect(fetcher).toHaveBeenCalledTimes(1); expect(a.kind).toBe("drizzle"); expect(a.high).toBe(15); expect(a.dryDays).toBe(1);
  expect(weatherLine(a, new Date("2026-11-07T23:00:00Z"))).toContain("Light drizzle in Durham, NC, 12°C, evening");
  const url = new URL(String(fetcher.mock.calls[0][0]));
  expect(url.searchParams.get("latitude")).toBe("36"); expect(url.searchParams.get("longitude")).toBe("-78.9");
  expect(JSON.stringify(a)).not.toMatch(/latitude|longitude/);
  now = 20 * 60_000; await get(durham, "America/New_York"); await get(raleigh, "America/New_York"); expect(fetcher).toHaveBeenCalledTimes(3);
 });
 it("coalesces requests and falls back to unknown for errors and unsupported labels", async () => {
  const fetcher = vi.fn(async () => { throw new Error("offline"); }); const get = createWeatherService(fetcher as typeof fetch);
  const [one, two] = await Promise.all([get(durham, "America/New_York"), get(durham, "America/New_York")]);
  expect(one.kind).toBe("unknown"); expect(two).toEqual(one); expect(fetcher).toHaveBeenCalledTimes(1);
  expect((await get({ label: "My location", lat: 36, lng: -78.9 })).kind).toBe("unknown"); expect(fetcher).toHaveBeenCalledTimes(1);
 });
 it("maps supported effects without inventing conditions", () => {
  expect([0, 3, 45, 51, 61, 71].map(code => weatherKind(code, 0))).toEqual(["clear", "clouds", "fog", "drizzle", "rain", "snow"]);
  expect(weatherKind(0, 40)).toBe("wind"); expect(weatherKind(999, 0)).toBe("unknown");
 });
});

it("requires verified clear skies and local night for stargazing", async () => {
 const get = createWeatherService((async () => new Response(JSON.stringify({ ...data, current: { ...data.current, weather_code: 0 } }))) as typeof fetch);
 const weather = await get(durham, "America/New_York");
 expect(canStargaze(weather, new Date("2026-11-08T03:00:00Z"))).toBe(true);
 expect(canStargaze(weather, new Date("2026-11-07T17:00:00Z"))).toBe(false);
 expect(canStargaze({ ...weather, kind: "clouds" }, new Date("2026-11-08T03:00:00Z"))).toBe(false);
 expect(canStargaze({ ...weather, kind: "unknown" }, new Date("2026-11-08T03:00:00Z"))).toBe(false);
});
