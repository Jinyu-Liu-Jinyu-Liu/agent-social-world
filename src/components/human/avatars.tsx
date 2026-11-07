import { skinUrl } from "./skin";
import type { Species } from "../../contracts";
const colors: Record<Species, string> = { frog: "#87b888", fox: "#df9b6d", cat: "#d2ae94", dog: "#c79d72", dinosaur: "#8fbca9", rabbit: "#d8c9c0", penguin: "#81949c", turtle: "#a4b77b", bear: "#b78e70", owl: "#bc9c87" };
export function Avatar({ species, className = "h-16 w-16" }: { species: Species; className?: string }) {
  const src = skinUrl(`avatar.${species}`);
  if (src) return <img src={src} alt={`${species} avatar`} className={className}/>;
  return <svg viewBox="0 0 100 100" className={className} role="img" aria-label={`${species} avatar`}>{["fox", "cat", "dog", "rabbit", "owl"].includes(species) ? <><path d={species === "rabbit" ? "M18 39 Q10 -8 32 7 L40 38 M60 38 L68 7 Q90 -8 82 39" : "M15 40 L19 5 L42 25 M58 25 L81 5 L85 40"} fill={colors[species]}/></> : <><circle cx="24" cy="25" r="15" fill={colors[species]}/><circle cx="76" cy="25" r="15" fill={colors[species]}/></>}<circle cx="50" cy="52" r="40" fill={colors[species]}/><circle cx="36" cy="48" r="4" fill="#433b36"/><circle cx="64" cy="48" r="4" fill="#433b36"/>{species === "penguin" || species === "owl" ? <path d="M44 58 L56 58 L50 67 Z" fill="#d7944f"/> : species === "frog" ? <path d="M35 64 Q50 75 65 64" fill="none" stroke="#433b36" strokeWidth="3"/> : null}<path d="M44 63 Q50 69 56 63" fill="none" stroke="#433b36" strokeWidth="3" strokeLinecap="round"/></svg>;
}
