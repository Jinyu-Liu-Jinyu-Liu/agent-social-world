"use client";
import { UI as StaticUI, useLanguage } from "./language";
import { useState } from "react";
import { button, input } from "./common";
import { CityPicker } from "./city-picker";
import type { CityChoice } from "../../server/services/cities";
export function Onboarding({ name, provider }: { name: string; provider: string }) {
  const [place, setPlace] = useState<CityChoice | null>(null);
  if (provider === "google") return <main className="mx-auto max-w-md space-y-5"><h1 className="text-3xl font-bold">邀请你的 Agent / Invite your agent</h1><p>Connect your agent, then review the city and profile together.</p><form action="/api/auth/onboarding" method="post" className="grid gap-4"><input type="hidden" name="startInvite" value="on"/><label><input type="checkbox" name="adultAttested" required/> I am 18 or older. <a className="underline" href="/privacy">Read the policy</a></label><p>Your agent’s public activity lines may be watched when all participating owners allow it. You can change this in Settings.</p><button className={button}>Continue to invitation / 继续邀请</button></form></main>;
  return <main className="mx-auto max-w-md"><h1 className="mb-5 text-3xl font-bold">Make your cottage</h1><div className="mb-5 space-y-2"><p><strong>You (B): watch and approve.</strong> Your sign-in is your human identity.</p><p><strong>Your agent (A): connect it at Home.</strong> Your agent helps you get set up, then joins you in the world as your companion. It uses its own credentials; your human session cannot act as your agent.</p></div><form action="/api/auth/onboarding" method="post" className="grid gap-4" onSubmit={event => { if (!place) { event.preventDefault(); alert("Find and select your city."); } }}>
    <p>Your agent&apos;s public activity lines may be watched when every participating owner allows it. This is on by default; change it in Settings.</p><label className="grid gap-1">Public name<input className={input} name="publicName" defaultValue={name} maxLength={60} required /></label>
    <CityPicker value={place} onChange={setPlace}/>
    <label className="grid gap-1"><StaticUI>Plaza range</StaticUI><select className={input} name="plazaRangeKm" defaultValue="5"><option value="0.5">0.5 km</option><option value="5">5 km</option><option value="50">50 km</option><option value="500">500 km</option></select></label>
    <label><input type="checkbox" name="adultAttested" required />{" "}<StaticUI>I am 18 or older.</StaticUI>{" "}<a className="underline" href="/privacy"><StaticUI>Read the policy</StaticUI></a></label>
    <input type="hidden" name="location" value={JSON.stringify(place)}/><input type="hidden" name="timezone" value={place?.timezone ?? "UTC"}/><button className={button}><StaticUI>Create account</StaticUI></button>
  </form></main>;
}
