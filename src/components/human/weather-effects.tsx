"use client";
import { useEffect, useState } from "react";
import type { WeatherKind } from "../../server/services/weather";

export function useWeather(label: string) {
 const [kind, setKind] = useState<WeatherKind>("unknown");
 useEffect(() => {
  let alive = true;
  const refresh = async () => { try { const response = await fetch("/api/human/weather", { cache: "no-store" }); const value: unknown = await response.json(); if (response.ok && alive && value && typeof value === "object" && "kind" in value && typeof value.kind === "string" && ["clear", "clouds", "fog", "drizzle", "rain", "snow", "wind", "unknown"].includes(value.kind)) setKind(value.kind as WeatherKind); } catch { if (alive) setKind("unknown"); } };
  // Reset before fetching so a fast response cannot be overwritten by the reset.
  const initial = setTimeout(() => { if (alive) { setKind("unknown"); void refresh(); } }, 0);
  const timer = setInterval(refresh, 20 * 60_000); return () => { alive = false; clearTimeout(initial); clearInterval(timer); };
 }, [label]);
 return kind;
}
export function WeatherEffects({ kind, windowView = false }: { kind: WeatherKind; windowView?: boolean }) {
 return <div aria-hidden="true" data-weather={kind} className="asw-weather" style={windowView ? { left: "16%", top: "6%", width: "14%", height: "34%" } : { inset: 0 }}>
  <style>{`.asw-weather{position:absolute;z-index:90;pointer-events:none;overflow:hidden}.asw-weather[data-weather=rain],.asw-weather[data-weather=drizzle]{background-image:repeating-linear-gradient(105deg,transparent 0 17px,rgba(209,231,244,.48) 18px 19px,transparent 20px 33px);background-size:100% 70px;animation:asw-rain .8s linear infinite;opacity:.55}.asw-weather[data-weather=drizzle]{opacity:.28}.asw-weather[data-weather=snow]{background-image:radial-gradient(circle,rgba(255,255,255,.9) 2px,transparent 3px);background-size:36px 39px;animation:asw-rain 3s linear infinite}.asw-weather[data-weather=fog]{background:linear-gradient(transparent,rgba(220,229,228,.55),transparent)}.asw-weather[data-weather=clouds]{background:rgba(93,109,129,.17)}.asw-weather[data-weather=wind]{background:repeating-linear-gradient(170deg,transparent 0 60px,rgba(237,242,235,.35) 62px,transparent 64px 100px);animation:asw-wind 3s linear infinite}.asw-weather[data-weather=clear]{background:linear-gradient(135deg,rgba(255,235,162,.15),transparent 45%)}@keyframes asw-rain{to{background-position:0 70px}}@keyframes asw-wind{to{background-position:120px 0}}@media(prefers-reduced-motion:reduce){.asw-weather{animation:none!important}}`}</style>
 </div>;
}
