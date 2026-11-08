import { and, eq, inArray, notExists, sql } from "drizzle-orm";
import { locationPoint } from "../../components/human/world-scene";
import { plazaCellCandidates } from "../../components/human/personal-space";
import { WorldLocationSchema } from "../../contracts";
import { agents, sceneSlots, soloSessions, systemMeta, worldMovements } from "../db/schema";
import type { Db } from "./types";

const hash = (id: string) => Array.from(id).reduce((value, char) => Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0, 2166136261);
export const sceneSpotKey = (area: string, spot: string | null) => (area === "plaza" || area === "activity") && spot ? `${area}:${spot}` : undefined;

/** Reconcile the authoritative world, not a viewer's visibility-filtered subset.
 * A locked row serializes concurrent viewers and the unique index enforces collision resolution. */
export async function reconcileSceneSlots(db: Db): Promise<Map<string, { spot: string; slot: number; worldCell: number }>> {
 return db.transaction(async tx => {
  await tx.insert(systemMeta).values({ key: "scene-slot-lock", value: "1" }).onConflictDoNothing();
  await tx.select().from(systemMeta).where(eq(systemMeta.key, "scene-slot-lock")).for("update");
  const [active, stored] = await Promise.all([
   tx.select({ id: agents.id, area: agents.locationArea, spot: agents.locationSpot, destination: worldMovements.destination }).from(agents).leftJoin(worldMovements, eq(worldMovements.agentId, agents.id)).where(and(eq(agents.status, "active"), notExists(tx.select({ id: soloSessions.agentId }).from(soloSessions).where(and(eq(soloSessions.agentId, agents.id), sql`${soloSessions.activity} like 'quest:%'`))))),
   tx.select().from(sceneSlots),
  ]);
  const desired = new Map<string, { spot: string; point: { x:number; y:number } }>();
  for (const agent of active) {
   const destination = agent.destination === null ? undefined : WorldLocationSchema.safeParse(agent.destination);
   const current = WorldLocationSchema.safeParse({area:agent.area,spot:agent.spot});
   const location = destination?.success ? destination.data : current.success ? current.data : undefined;
   const key = location ? sceneSpotKey(location.area,location.spot) : sceneSpotKey(agent.area,agent.spot);
   if (key) desired.set(agent.id, { spot:key, point:location?.area === "plaza" ? locationPoint(location).pose : {x:90,y:88} });
  }
  const stale = stored.filter(row => desired.get(row.agentId)?.spot !== row.spot);
  if (stale.length) await tx.delete(sceneSlots).where(inArray(sceneSlots.agentId, stale.map(row => row.agentId)));
  const kept = stored.filter(row => desired.get(row.agentId)?.spot === row.spot);
  const result = new Map(kept.map(row => [row.agentId, { spot: row.spot, slot: row.slot, worldCell: row.worldCell }]));
  const occupied = new Map<string, Set<number>>();
  for (const row of kept) { const slots = occupied.get(row.spot) ?? new Set<number>(); slots.add(row.slot); occupied.set(row.spot, slots); }
  const usedCells = new Set(kept.map(row => row.worldCell));
  const additions: { agentId: string; spot: string; slot: number; worldCell: number }[] = [];
  for (const [agentId, target] of [...desired].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
   if (result.has(agentId)) continue;
   const { spot, point } = target;
   const slots = occupied.get(spot) ?? new Set<number>();
   // Start in the first ring, then probe outward; occupied slots never move.
   let slot = hash(agentId) % 8;
   while (slots.has(slot)) slot++;
   slots.add(slot); occupied.set(spot, slots);
   const candidates = plazaCellCandidates(point);
   const start = hash(agentId) % 4;
   let worldCell = candidates.slice(start).find(cell => !usedCells.has(cell)) ?? candidates.slice(0,start).find(cell => !usedCells.has(cell));
   if (worldCell === undefined) { worldCell = 32; while (usedCells.has(worldCell)) worldCell++; }
   usedCells.add(worldCell); additions.push({ agentId, spot, slot, worldCell }); result.set(agentId, { spot, slot, worldCell });
  }
  if (additions.length) await tx.insert(sceneSlots).values(additions);
  return result;
 });
}
