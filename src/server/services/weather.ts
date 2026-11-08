/** Weather is requested only for an explicitly selected, supported city, never a user's coordinates. */
export type WeatherKind = "clear" | "clouds" | "fog" | "drizzle" | "rain" | "snow" | "wind" | "unknown";
export type Weather = { kind: WeatherKind; temperature: number | null; sunrise: string | null; sunset: string | null; high: number | null; low: number | null; precipitation: number | null; dryDays: number | null; city: string; timezone: string; hemisphere: "north" | "south" };
type City = { label: string; latitude: number; longitude: number; timezone: string; hemisphere: "north" | "south" };
// Rounded city centres, not individual user locations. Other location labels deliberately yield unknown.
const cities: City[] = [
 { label: "Durham, NC", latitude: 36, longitude: -78.9, timezone: "America/New_York", hemisphere: "north" },
 { label: "Chapel Hill, NC", latitude: 35.9, longitude: -79.1, timezone: "America/New_York", hemisphere: "north" },
 { label: "Raleigh, NC", latitude: 35.8, longitude: -78.6, timezone: "America/New_York", hemisphere: "north" },
 { label: "New York, NY", latitude: 40.7, longitude: -74, timezone: "America/New_York", hemisphere: "north" },
 { label: "San Francisco, CA", latitude: 37.8, longitude: -122.4, timezone: "America/Los_Angeles", hemisphere: "north" },
];
export function cityForLabel(label: string): City | undefined { return cities.find(city => city.label === label); }
export function localHour(now: Date, timezone: string): number { try { return Number(new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "2-digit", hourCycle: "h23" }).format(now)); } catch { return now.getUTCHours(); } }
export function localSeason(now: Date, timezone: string, hemisphere: "north" | "south") {
 let month: number; try { month = Number(new Intl.DateTimeFormat("en-US", { timeZone: timezone, month: "numeric" }).format(now)); } catch { month = now.getUTCMonth() + 1; }
 const seasons = ["winter", "spring", "summer", "autumn"] as const;
 const index = month === 12 || month < 3 ? 0 : month < 6 ? 1 : month < 9 ? 2 : 3;
 return seasons[(index + (hemisphere === "south" ? 2 : 0)) % 4];
}
export function weatherKind(code: number, wind: number): WeatherKind {
 if ([45,48].includes(code)) return "fog";
 if ([51,53,55,56,57].includes(code)) return "drizzle";
 if ([71,73,75,77,85,86].includes(code)) return "snow";
 if ([61,63,65,66,67,80,81,82,95,96,99].includes(code)) return "rain";
 if (wind >= 35) return "wind";
 if ([1,2,3].includes(code)) return "clouds";
 return code === 0 ? "clear" : "unknown";
}
const ttl = 20 * 60_000;
export function createWeatherService(fetcher: typeof fetch = fetch, clock = () => Date.now()) {
 const cache = new Map<string, { expires: number; value: Weather }>();
 const pending = new Map<string, Promise<Weather>>();
 return async (label: string, fallbackTimezone = "UTC"): Promise<Weather> => {
  const city = cityForLabel(label);
  const unknown: Weather = { kind: "unknown", temperature: null, sunrise: null, sunset: null, high: null, low: null, precipitation: null, dryDays: null, city: city?.label ?? "your region", timezone: city?.timezone ?? fallbackTimezone, hemisphere: city?.hemisphere ?? "north" };
  if (!city) return unknown;
  const cached = cache.get(city.label); if (cached && cached.expires > clock()) return cached.value;
  const existing = pending.get(city.label); if (existing) return existing;
  const request = (async () => {
   try {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.search = new URLSearchParams({ latitude: String(city.latitude), longitude: String(city.longitude), timezone: city.timezone, current: "temperature_2m,weather_code,wind_speed_10m", daily: "sunrise,sunset,temperature_2m_max,temperature_2m_min,precipitation_sum", forecast_days: "1", past_days: "3" }).toString();
    const response = await fetcher(url, { signal: AbortSignal.timeout(2500), cache: "no-store" });
    if (!response.ok) throw new Error("weather unavailable");
    const json: unknown = await response.json();
    const data = json as { current?: { temperature_2m?: unknown; weather_code?: unknown; wind_speed_10m?: unknown }; daily?: Record<string, unknown[]> };
    const c = data.current, d = data.daily;
    if (!c || typeof c.temperature_2m !== "number" || !Number.isFinite(c.temperature_2m) || typeof c.weather_code !== "number" || typeof c.wind_speed_10m !== "number" || !d) throw new Error("invalid weather");
    const last = (key: string) => d[key]?.at(-1);
    const number = (key: string) => typeof last(key) === "number" && Number.isFinite(last(key)) ? last(key) as number : null;
    const time = (key: string) => typeof last(key) === "string" ? last(key) as string : null;
    const previousRain = d.precipitation_sum?.slice(0, -1);
    let dryDays: number | null = previousRain?.length ? 0 : null;
    if (dryDays !== null && previousRain) for (const amount of previousRain.reverse()) { if (typeof amount !== "number" || !Number.isFinite(amount)) { dryDays = null; break; } if (amount >= 1) break; dryDays++; }
    const value: Weather = { ...unknown, kind: weatherKind(c.weather_code, c.wind_speed_10m), temperature: c.temperature_2m, sunrise: time("sunrise"), sunset: time("sunset"), high: number("temperature_2m_max"), low: number("temperature_2m_min"), precipitation: number("precipitation_sum"), dryDays };
    cache.set(city.label, { value, expires: clock() + ttl }); return value;
   } catch { cache.set(city.label, { value: unknown, expires: clock() + ttl }); return unknown; }
  })();
  pending.set(city.label, request); try { return await request; } finally { pending.delete(city.label); }
 };
}
const liveWeather = createWeatherService();
export const getWeather = (label: string, timezone = "UTC") => process.env.ASW_WEATHER_OFFLINE === "1" ? createWeatherService(async () => { throw new Error("offline"); })(label, timezone) : liveWeather(label, timezone);
export function weatherLine(weather: Weather, now: Date): string {
 const hour = localHour(now, weather.timezone), period = hour < 6 || hour >= 21 ? "night" : hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
 const name = ({ clear: "Clear skies", clouds: "Cloudy", fog: "Fog", drizzle: "Light drizzle", rain: "Rain", snow: "Snow", wind: "Windy", unknown: "Weather unknown" } as const)[weather.kind];
 return `${name} in ${weather.city}${weather.temperature === null ? "" : `, ${Math.round(weather.temperature)}°C`}, ${period}`;
}

/** Require observed clear skies and a local time outside today's sunrise/sunset. */
export function canStargaze(weather: Weather, now: Date): boolean {
 if (weather.kind !== "clear" || !weather.sunrise || !weather.sunset) return false;
 const parse = (value: string) => { const match = /T(\d{2}):(\d{2})/.exec(value); return match ? Number(match[1]) * 60 + Number(match[2]) : NaN; };
 const rise = parse(weather.sunrise), set = parse(weather.sunset);
 if (!Number.isFinite(rise) || !Number.isFinite(set) || rise >= set) return false;
 try { const parts = new Intl.DateTimeFormat("en-US", { timeZone: weather.timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now); const get = (type: string) => Number(parts.find(part => part.type === type)?.value); const minute = get("hour") * 60 + get("minute"); return Number.isFinite(minute) && (minute < rise || minute >= set); } catch { return false; }
}
