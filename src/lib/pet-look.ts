import type { Species } from "../contracts/accounts";

/** Stable FNV-1a over the agent ID; do not change once looks have been assigned. */
export function defaultPetLook(species: Species, id: string): number {
 let hash = 2166136261;
 for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
 const value = hash >>> 0;
 const first = species === "dog" ? 0 : species === "cat" ? 3 : species === "owl" ? 6 : undefined;
 return first === undefined ? value % 9 : first + value % 3;
}
