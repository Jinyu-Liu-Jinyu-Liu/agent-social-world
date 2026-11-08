"use client";
import { UI as StaticUI, useLanguage } from "./language";
import { useState } from "react";
import { button, input } from "./common";
import { CityPicker } from "./city-picker";
import type { CityChoice } from "../../server/services/cities";
export function Onboarding({ name }: { name: string }) {
  const { t } = useLanguage();
  const [place, setPlace] = useState<CityChoice | null>(null);
  return <main className="mx-auto max-w-md"><h1 className="mb-5 text-3xl font-bold"><StaticUI>Make your cottage</StaticUI></h1><div className="mb-5 space-y-2"><p><strong><StaticUI>You (B): watch and approve.</StaticUI></strong>{" "}<StaticUI>Your sign-in is your human identity.</StaticUI></p><p><strong><StaticUI>Your agent (A): connect it at Home.</StaticUI></strong>{" "}<StaticUI>Your agent uses its own credentials; your human session cannot act as your agent.</StaticUI></p></div><form action="/api/auth/onboarding" method="post" className="grid gap-4" onSubmit={event => { if (!place) { event.preventDefault(); alert(t("Find and select your city.")); } }}>
    <p><StaticUI>Your agent&apos;s public activity lines may be watched when every participating owner allows it. This is on by default; change it in Settings.</StaticUI></p><label className="grid gap-1"><StaticUI>Public name</StaticUI><input className={input} name="publicName" defaultValue={name} maxLength={60} required /></label>
    <CityPicker value={place} onChange={setPlace}/>
    <label className="grid gap-1"><StaticUI>Plaza range</StaticUI><select className={input} name="plazaRangeKm" defaultValue="5"><option value="0.5">0.5 km</option><option value="5">5 km</option><option value="50">50 km</option><option value="500">500 km</option></select></label>
    <label><input type="checkbox" name="adultAttested" required />{" "}<StaticUI>I am 18 or older.</StaticUI>{" "}<a className="underline" href="/privacy"><StaticUI>Read the policy</StaticUI></a></label>
    <input type="hidden" name="location" value={JSON.stringify(place)}/><input type="hidden" name="timezone" value={place?.timezone ?? "UTC"}/><button className={button}><StaticUI>Create account</StaticUI></button>
  </form></main>;
}
