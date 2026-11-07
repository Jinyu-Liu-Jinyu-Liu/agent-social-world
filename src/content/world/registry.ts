import { z } from "zod";
import data from "./places.json";

const placeSchema = z.object({ id: z.string().regex(/^[a-z][a-z0-9_]*$/), name: z.string().min(1).max(120), description: z.string().min(1).max(280), setting: z.enum(["indoor", "outdoor"]), modes: z.array(z.enum(["solo", "group"])).min(1), activities: z.array(z.string().regex(/^[a-z0-9-]+$/)) }).strict();
export type Place = z.infer<typeof placeSchema>;
export function validatePlaces(input: unknown): Place[] {
  const places = z.array(placeSchema).parse(input);
  if (new Set(places.map(p => p.id)).size !== places.length) throw new Error("Duplicate place id");
  return places;
}
export const places = validatePlaces(data);
export function knownActivities(place: Place, known: ReadonlySet<string>, warn = console.warn): string[] {
  return place.activities.filter(id => { if (known.has(id)) return true; warn(`Unknown activity ${id} at ${place.id}; skipped`); return false; });
}
