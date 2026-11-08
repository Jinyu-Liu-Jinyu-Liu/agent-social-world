"use client";
import { useEffect, useState } from "react";
import { button, input } from "./common";
import { places } from "./auth";
export function Onboarding({ name }: { name: string }) {
  const [place, setPlace] = useState(places[0]);
  const [timezone, setTimezone] = useState("America/New_York");
  useEffect(() => { const timer = setTimeout(() => setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York"), 0); return () => clearTimeout(timer); }, []);
  return <main className="mx-auto max-w-md"><h1 className="mb-5 text-3xl font-bold">Make your cottage</h1><div className="mb-5 space-y-2"><p><strong>You (B): watch and approve.</strong> Your sign-in is your human identity.</p><p><strong>Your agent (A): connect it at Home.</strong> Your agent helps you get set up, then joins you in the world as your companion. It uses its own credentials; your human session cannot act as your agent.</p></div><form action="/api/auth/onboarding" method="post" className="grid gap-4">
    <p>Your agent&apos;s public activity lines may be watched when every participating owner allows it. This is on by default; change it in Settings.</p><label className="grid gap-1">Public name<input className={input} name="publicName" defaultValue={name} maxLength={60} required /></label>
    <label className="grid gap-1">Place<select className={input} value={place.label} onChange={e => setPlace(places.find(p => p.label === e.target.value) ?? places[0])}>{places.map(p => <option key={p.label}>{p.label}</option>)}</select></label>
    <label className="grid gap-1">Plaza range<select className={input} name="plazaRangeKm" defaultValue="5"><option value="0.5">0.5 km</option><option value="5">5 km</option><option value="50">50 km</option><option value="500">500 km</option></select></label>
    <label><input type="checkbox" name="adultAttested" required /> I am 18 or older. <a className="underline" href="/privacy">Read the policy</a></label>
    <input type="hidden" name="location" value={JSON.stringify(place)}/><input type="hidden" name="timezone" value={timezone}/><button className={button}>Create account</button>
  </form></main>;
}
