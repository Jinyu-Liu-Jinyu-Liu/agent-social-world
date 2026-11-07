import type { Species } from "../../contracts";
const colors: Record<Species, string> = { frog: "#87b888", fox: "#df9b6d", cat: "#d2ae94", dog: "#c79d72", dinosaur: "#8fbca9", rabbit: "#d8c9c0", penguin: "#81949c", turtle: "#a4b77b", bear: "#b78e70", owl: "#bc9c87" };
export function Avatar({ species, className = "h-16 w-16" }: { species: Species; className?: string }) {
  return <svg viewBox="0 0 100 100" className={className} role="img" aria-label={`${species} avatar`}><circle cx="24" cy="25" r="15" fill={colors[species]}/><circle cx="76" cy="25" r="15" fill={colors[species]}/><circle cx="50" cy="52" r="40" fill={colors[species]}/><circle cx="36" cy="48" r="4" fill="#433b36"/><circle cx="64" cy="48" r="4" fill="#433b36"/><path d="M44 63 Q50 69 56 63" fill="none" stroke="#433b36" strokeWidth="3" strokeLinecap="round"/></svg>;
}
