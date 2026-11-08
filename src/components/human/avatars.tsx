"use client";
import { useEffect, useState } from "react";
import type { Species } from "../../contracts";
import { WardrobeLayers } from "./wardrobe";
import { PET_BY_SPECIES, PET_NAMES, petUrl } from "./pets";

const key = (id: string) => `asw-pet-look:${id}`;
function readLook(id: string | undefined, fallback: number) {
 if (!id) return fallback;
 try { const value = localStorage.getItem(key(id)); const n = value === null ? NaN : Number(value); return Number.isInteger(n) && n >= 0 && n < PET_NAMES.length ? n : fallback; } catch { return fallback; }
}
export function usePetLook(species: Species, id?: string) {
 const fallback = PET_BY_SPECIES[species];
 const [look, setLook] = useState(fallback);
 useEffect(() => {
  const update = () => setLook(readLook(id, fallback));
  update(); window.addEventListener("storage", update); window.addEventListener("pet-look", update);
  return () => { window.removeEventListener("storage", update); window.removeEventListener("pet-look", update); };
 }, [id, fallback]);
 return look;
}
export function PetImage({ species, id, frame = "idle", className = "h-16 w-16" }: { species: Species; id?: string; frame?: string; className?: string }) {
 const look = usePetLook(species, id);
 const [step, setStep] = useState(0);
 useEffect(() => {
  if (frame !== "activity") return;
  const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  let timer: ReturnType<typeof setInterval> | undefined;
  const update = () => { if (timer) clearInterval(timer); if (!media?.matches) timer = setInterval(() => setStep(n => (n + 1) % 4), 250); };
  update(); media?.addEventListener("change", update);
  return () => { if (timer) clearInterval(timer); media?.removeEventListener("change", update); };
 }, [frame]);
 const actualFrame = frame === "activity" ? (look >= 6 ? `fly-${[0, 1, 2, 1][step]}` : `board-${step}`) : look >= 6 && frame.startsWith("board") ? "fly-1" : frame;
 return <span className={`relative inline-block ${className}`}><img src={petUrl(look, actualFrame)} alt={`${species} avatar`} aria-label={`${species} avatar`} className="block h-full w-full" onError={e => { const fallback = petUrl(0); if (!e.currentTarget.src.endsWith(fallback)) e.currentTarget.src = fallback; }}/><WardrobeLayers id={id} pet={look} frame={actualFrame}/></span>
}
export const Avatar = PetImage;
export function PetPicker({ id, species, name }: { id: string; species: Species; name: string }) {
 const selected = usePetLook(species, id);
 const [error, setError] = useState("");
 return <label className="block mt-3">{name}&apos;s look (this browser) <select aria-label={`${name} look`} value={selected} onChange={e => { try { localStorage.setItem(key(id), e.target.value); window.dispatchEvent(new Event("pet-look")); setError(""); } catch { setError("Could not save this look in your browser."); } }}>{PET_NAMES.map((label, i) => <option key={label} value={i}>{label}</option>)}</select>{error && <span role="alert">{error}</span>}</label>;
}
