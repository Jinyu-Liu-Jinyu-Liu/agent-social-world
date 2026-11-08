"use client";
import { useEffect, useState } from "react";
import type { HumanHome } from "../../contracts";
import { solarPosition } from "./solar";
import { useWeather, WeatherEffects } from "./weather-effects";
import { useLanguage } from "./language";

const base = "/assets/place-scenes/";
export const stationArt = {
 post_office: "station_post", classroom: "station_class", game_tables: "station_games", quiet_corners: "station_quiet",
} as const;
export const placeArt = {
 school: "school", arcade: "arcade", library_corner: "library_corner", willow_lake: "willow_lake", star_hill: "star_hill", seed_garden: "seed_garden", workshop: "workshop", post_office: "post_office", mountain_trail: "mountain_trail", cinema: "cinema", story_corner: "story_corner", night_sky_walk: "night_sky_walk", museum: "museum", little_shop: "little_shop", dressing_room: "dressing_room",
} as const;
export function sceneImage(name: string, mode: "day" | "night" = "day") { return `${base}${name}-${mode}.webp`; }
export function useNight(home?: HumanHome) {
 const [now, setNow] = useState<Date>();
 useEffect(() => { const tick = () => setNow(new Date()); tick(); const timer = setInterval(tick, 60000); return () => clearInterval(timer); }, []);
 if (!home || !now) return 0;
 const elevation = solarPosition(now, home.human.location.lat, home.human.location.lng).elevation;
 return 1 - Math.max(0, Math.min(1, (elevation + 6) / 18));
}
function OutdoorEffects({ home }: { home: HumanHome }) {
 const weather = useWeather(home.human.location.label);
 return <WeatherEffects kind={weather}/>;
}
export function PlaceArt({ id, outdoor, home, label }: { id: keyof typeof placeArt; outdoor: boolean; home?: HumanHome; label?: string }) {
 const { t } = useLanguage();
 const night = useNight(home); const art = placeArt[id];
 return <>
  <img data-place-art={id} src={sceneImage(art)} alt={label ? `${t("Place illustration")}: ${label}` : ""} className="absolute inset-0 h-full w-full [image-rendering:pixelated]"/>
  {outdoor && <img data-place-night={id} src={sceneImage(art, "night")} alt="" className="absolute inset-0 h-full w-full [image-rendering:pixelated]" style={{ opacity: night }}/>}
  {outdoor && home && <OutdoorEffects home={home}/>}
 </>;
}

export function ActivityRoomArt() {
 const { t } = useLanguage();
 return <div role="img" aria-label={t("Activity Room stations")} className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-1 bg-[#a77d5e] p-1">{Object.entries(stationArt).map(([id, art]) => <img key={id} data-station-art={id} src={sceneImage(art)} alt="" className="h-full w-full [image-rendering:pixelated]"/>)}</div>;
}
