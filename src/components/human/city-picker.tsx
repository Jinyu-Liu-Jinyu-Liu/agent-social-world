"use client";
import { useState } from "react";
import { input } from "./common";
import { UI, useLanguage } from "./language";
import type { CityChoice } from "../../server/services/cities";
export function CityPicker({ value, onChange }: { value: CityChoice | null; onChange: (city: CityChoice | null) => void }) {
 const { t } = useLanguage();
 const [query, setQuery] = useState(value?.label ?? ""); const [choices, setChoices] = useState<CityChoice[]>([]); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
 async function search() { setBusy(true); setError(""); try { const result = await fetch(`/api/cities?q=${encodeURIComponent(query)}`); if (!result.ok) throw Error(); const data = await result.json() as { cities: CityChoice[] }; setChoices(data.cities); if (!data.cities.length) setError("No matching city found."); } catch { setError("City search unavailable. Please retry."); } finally { setBusy(false); } }
 return <div className="grid gap-2"><label className="grid gap-1"><UI>City</UI><input className={input} value={query} maxLength={80} onChange={event => { setQuery(event.target.value); setChoices([]); onChange(null); }} placeholder={t("Search for a city")} /></label><button type="button" className="text-left underline" disabled={busy || query.trim().length < 2} onClick={() => void search()}>{t(busy ? "Searching…" : "Find city")}</button>{error && <p role="alert">{t(error)}</p>}{choices.length > 0 && <label className="grid"><UI>Select a city</UI><select className={input} value="" onChange={event => { const city = choices[Number(event.target.value)]; if (city) { const { region: _region, ...selected } = city; void _region; onChange(selected); setQuery(city.label); setChoices([]); } }}><option value="" disabled>{t("Choose a result")}</option>{choices.map((city, i) => <option key={`${city.label}:${city.lat}:${city.lng}`} value={i}>{city.label}{city.region ? ` · ${city.region}` : ""} · {city.timezone}</option>)}</select></label>}{value && <p><UI>Selected:</UI>{" "}{value.label} · {value.timezone}</p>}</div>;
}
