import { describe, expect, it } from "vitest";
import type { Species } from "../contracts/accounts";
import { defaultPetLook } from "./pet-look";

describe("default pet looks", () => {
 it("is stable and stays within the matching artwork family", () => {
  for (const [species, min, max] of [["dog", 0, 2], ["cat", 3, 5], ["owl", 6, 8]] as const) {
   const looks = Array.from({ length: 100 }, (_, i) => defaultPetLook(species, `agent_${i}`));
   expect(new Set(looks).size).toBe(3);
   expect(looks.every(n => n >= min && n <= max)).toBe(true);
   expect(defaultPetLook(species, "agent_42")).toBe(defaultPetLook(species, "agent_42"));
  }
 });
 it("uses all artwork for species without matching drawings", () => {
  for (const species of ["frog", "fox", "dinosaur", "rabbit", "penguin", "turtle", "bear"] as Species[]) {
   const looks = new Set(Array.from({ length: 500 }, (_, i) => defaultPetLook(species, `agent_${i}`)));
   expect([...looks].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  }
 });
});
