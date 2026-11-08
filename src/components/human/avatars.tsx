"use client";
import { UI as StaticUI, useLanguage } from "./language";
import { useEffect, useState } from "react";
import type { Species } from "../../contracts";
import { WardrobeLayers } from "./wardrobe";
import { defaultPetLook, PET_NAMES, petUrl } from "./pets";
import { api } from "../../lib/api/client";
import { useAction } from "../../lib/api/use-action";

export function PetImage({ species, id, look, frame = "idle", className = "h-16 w-16" }: { species: Species; id?: string; look?: number | null; frame?: string; className?: string }) {
 const { t, language } = useLanguage();
 const avatarLabel = language === "zh" ? `${t(species)}${t("avatar")}` : `${species} avatar`;
 const skin = look ?? defaultPetLook(species, id ?? species);
 const [step, setStep] = useState(0);
 useEffect(() => {
  if (frame !== "activity") return;
  const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  let timer: ReturnType<typeof setInterval> | undefined;
  const update = () => { if (timer) clearInterval(timer); if (!media?.matches) timer = setInterval(() => setStep(n => (n + 1) % 4), 250); };
  update(); media?.addEventListener("change", update);
  return () => { if (timer) clearInterval(timer); media?.removeEventListener("change", update); };
 }, [frame]);
 const actualFrame = frame === "activity" ? (skin >= 6 ? `fly-${[0, 1, 2, 1][step]}` : `board-${step}`) : skin >= 6 && frame.startsWith("board") ? "fly-1" : frame;
 return <span className={`relative inline-block ${className}`}><img src={petUrl(skin, actualFrame)} alt={avatarLabel} aria-label={avatarLabel} className="block h-full w-full" onError={e => { const fallback = petUrl(0); if (!e.currentTarget.src.endsWith(fallback)) e.currentTarget.src = fallback; }}/><WardrobeLayers id={id} pet={skin} frame={actualFrame}/></span>
}
export const Avatar = PetImage;
export function PetPicker({ id, species, name, look, refresh }: { id: string; species: Species; name: string; look?: number | null; refresh: () => void }) {
 const { language } = useLanguage(); const action = useAction(refresh);
 return <label className="block mt-3">{name}<StaticUI>&apos;s look</StaticUI>{" "}<select aria-label={language === "zh" ? `${name}的外观` : `${name} look`} value={look ?? defaultPetLook(species, id ?? species)} disabled={action.busy || action.retryable} onChange={e => { const petLook = Number(e.target.value); action.start(key => api.settings({ agentLook: { agentId: id, petLook } }, key)); }}>{PET_NAMES.map((label, i) => <option key={label} value={i}>{label}</option>)}</select>{action.error && <span role="alert">{action.error} {action.retryable && <button onClick={action.retry}><StaticUI>Retry</StaticUI></button>}</span>}</label>;
}
