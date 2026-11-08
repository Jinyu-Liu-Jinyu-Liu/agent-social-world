import { TimeZoneSchema } from "../../contracts/energy";

export type CityChoice = { label: string; country: string; timezone: string; lat: number; lng: number; region?: string };
export const coarseCoordinate = (value: number) => Math.round(value * 10) / 10;
/** Geocoder precision stays on the server; only city-level coordinates leave this function. */
export async function searchCities(query: string, fetcher: typeof fetch = fetch): Promise<CityChoice[]> {
 const name = query.trim();
 if (name.length < 2 || name.length > 80) return [];
 const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
 url.search = new URLSearchParams({ name, count: "10", language: "en", format: "json" }).toString();
 const response = await fetcher(url, { signal: AbortSignal.timeout(5000), cache: "no-store" });
 if (!response.ok) throw new Error("City search unavailable");
 const body: unknown = await response.json();
 if (!body || typeof body !== "object" || !("results" in body) || !Array.isArray(body.results)) return [];
 const seen = new Set<string>();
 return body.results.flatMap((item: unknown) => {
  if (!item || typeof item !== "object") return [];
  const c = item as Record<string, unknown>;
  if (typeof c.name !== "string" || typeof c.country !== "string" || typeof c.timezone !== "string" || !TimeZoneSchema.safeParse(c.timezone).success || typeof c.latitude !== "number" || !Number.isFinite(c.latitude) || Math.abs(c.latitude) > 90 || typeof c.longitude !== "number" || !Number.isFinite(c.longitude) || Math.abs(c.longitude) > 180 || typeof c.feature_code !== "string" || !c.feature_code.startsWith("PPL")) return [];
  const label = `${c.name}, ${c.country}`; if (label.length > 80 || c.country.length > 80) return [];
  const city: CityChoice = { label, country: c.country, timezone: c.timezone, lat: coarseCoordinate(c.latitude), lng: coarseCoordinate(c.longitude), ...(typeof c.admin1 === "string" && c.admin1.length <= 80 ? { region: c.admin1 } : {}) };
  const key = JSON.stringify(city); if (seen.has(key)) return []; seen.add(key); return [city];
 });
}
