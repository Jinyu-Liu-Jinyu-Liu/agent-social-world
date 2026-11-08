import type { WeatherKind } from "../../server/services/weather";
import "./ui-kit.css";

export type KitIconName =
 | "letters" | "message" | "group-chat" | "call" | "rooms" | "cards" | "friends" | "collection" | "gallery" | "approvals" | "more"
 | "dressing" | "companion" | "map" | "inventory" | "journal" | "home" | "door" | "activity" | "pencil" | "pawn" | "quiet" | "scroll" | "zoom-in" | "zoom-out" | "menu"
 | "goal-explore" | "goal-create" | "goal-story" | "badge-gold" | "badge-sticker" | "badge-locked" | "badge-place" | "medal-friend" | "medal-create" | "medal-rare"
 | "weather-clear" | "weather-clear-night" | "weather-clouds" | "weather-fog" | "weather-drizzle" | "weather-rain" | "weather-snow" | "weather-wind" | "weather-unknown"
 | "time-dawn" | "time-day" | "time-dusk" | "time-night"
 | "mini-check-on" | "mini-check-off" | "mini-arrow-right" | "mini-arrow-up-right" | "mini-arrow-down" | "mini-home" | "mini-tree" | "mini-spark" | "mini-letter" | "mini-find" | "mini-star" | "mini-energy" | "mini-close" | "mini-dots";

/** Decorative by default. Pass alt only when the glyph it replaces carried meaning that no nearby text repeats. */
export function KitIcon({ name, alt = "", className }: { name: KitIconName; alt?: string; className?: string }) {
 const size = name.startsWith("mini-") ? 18 : 32;
 return <img src={`/assets/ui-kit/icons/${name}.png`} alt={alt} width={size} height={size} draggable={false} className={className ? `uk-icon ${className}` : "uk-icon"}/>;
}

export function weatherIcon(kind: WeatherKind, night: boolean): KitIconName {
 return kind === "clear" && night ? "weather-clear-night" : `weather-${kind}`;
}
export const weatherLabels: Record<WeatherKind, string> = { clear: "Clear", clouds: "Cloudy", fog: "Foggy", drizzle: "Drizzle", rain: "Rain", snow: "Snow", wind: "Windy", unknown: "Weather unavailable" };

/** `night` is the 0–1 solar value from useNight; the partial band is twilight. */
export function timeIcon(night: number, localHour: number): KitIconName {
 if (night <= 0) return "time-day";
 if (night >= 1) return "time-night";
 return localHour < 12 ? "time-dawn" : "time-dusk";
}
