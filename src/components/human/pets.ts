import type { HumanHome } from "../../contracts";
export { PET_BY_SPECIES } from "../../contracts/pets";

// Penny's world.js: golden retriever, dachshund, shepherd, Maine coon,
// Siamese, Persian, snowy owl, barn owl, great grey owl. Approximate mappings
// for species without a matching drawing retain the nearest silhouette/color.
export const PET_NAMES = ["Golden retriever", "Dachshund", "German shepherd", "Maine coon", "Siamese cat", "Persian cat", "Snowy owl", "Barn owl", "Great grey owl"] as const;
export const PET_ART = "/assets/penny-demo/assets/animation/";
export const petUrl = (skin: number, frame = "idle") => `${PET_ART}pet-${skin}-${frame}.png`;
export function isActive(home: HumanHome, id: string) {
 const entry = home.agents.find(e => e.agent.id === id);
 if (!entry || entry.agent.status !== "active") return false;
 const bindings = home.bindings.filter(b => b.agentId === id);
 return bindings.length === 0 || bindings.some(b => b.status === "active");
}
