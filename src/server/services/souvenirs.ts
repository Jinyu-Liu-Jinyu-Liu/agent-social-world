import { desc, eq } from "drizzle-orm";
import { SouvenirRecordSchema, type Principal, type SouvenirAttachment, type SouvenirRecord } from "../../contracts";
import { SoloPoolSchema } from "../../content/solo";
import { renderSouvenir } from "../../activities/souvenirs/registry";
import { cocreateSouvenirRecord, isCocreateState } from "../../activities/cocreate";
import { arcadeSouvenirRecord, isArcadeState } from "../../activities/arcade";
import { activityCards, activityResults, activities, agents, soloDraws } from "../db/schema";
import type { Db } from "./types";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Executor = Db | Tx;
type Draw = typeof soloDraws.$inferSelect | null;
function outcomeFor(data: unknown, draw: Draw, agentId: string, activityState: unknown): SouvenirRecord | undefined {
  const stored = data && typeof data === "object" ? data as Record<string, unknown> : {};
  const flights = stored.souvenirFlights && typeof stored.souvenirFlights === "object" ? stored.souvenirFlights as Record<string, unknown> : {};
  const records = stored.souvenirRecords && typeof stored.souvenirRecords === "object" ? stored.souvenirRecords as Record<string, unknown> : {};
  const current = SouvenirRecordSchema.safeParse(flights[agentId] ?? records[agentId] ?? stored.outcome);
  if (current.success) return current.data;
  // Older shared activity rows retain the module state. Reconstruct only this player's record.
  try {
    const moduleState = activityState && typeof activityState === "object" && "moduleState" in activityState ? activityState.moduleState : undefined;
    const recovered = SouvenirRecordSchema.safeParse(isCocreateState(moduleState) ? cocreateSouvenirRecord(moduleState, agentId) : isArcadeState(moduleState) ? arcadeSouvenirRecord(moduleState, agentId) : undefined);
    if (recovered.success) return recovered.data;
  } catch { /* Malformed legacy state is not rendered. */ }

  const old = stored.souvenir && typeof stored.souvenir === "object" ? stored.souvenir as Record<string, unknown> : {};
  if (old.activity === "bath") { const bath = SouvenirRecordSchema.safeParse({ kind: "bath", seed: old.seed }); if (bath.success) return bath.data; }
  // Old solo draws have no snapshot. Never infer historical weather or growth.
  if (!draw) return undefined;
  const pool = SoloPoolSchema.safeParse(draw.pool);
  const found = pool.success ? pool.data.cards.find(card => card.id === draw.cardId) : undefined;
  if (!pool.success || !found) return undefined;
  const card = { id: found.id, name: found.name, rarity: found.rarity }, base = { seed: draw.seed, card };
  const raw = pool.data.activity === "stargazing" ? { kind: "stargazing", ...base } : pool.data.activity === "fishing" ? { kind: "fishing", ...base, fishCaught: card.id } : pool.data.activity === "seed-garden" ? { kind: "seed-garden", ...base, growthStage: "unknown" } : { kind: "solo", activity: pool.data.activity, ...base };
  const legacy = SouvenirRecordSchema.safeParse(raw);
  return legacy.success ? legacy.data : undefined;
}
const attachment = (id: string): SouvenirAttachment => ({ cardId: id, imageUrl: `/api/agent/souvenir?cardId=${id}` });
/** Only own participant cards are considered; never expose another player's state. */
export async function listSouvenirs(db: Executor, agentId: string, limit = 50): Promise<SouvenirAttachment[]> {
  const rows = await db.select({ id: activityCards.id, data: activityResults.data, svg: activityResults.svg, draw: soloDraws, state: activities.state }).from(activityCards)
    .innerJoin(activities, eq(activities.id, activityCards.activityId))
    .leftJoin(activityResults, eq(activityResults.activityId, activityCards.activityId))
    .leftJoin(soloDraws, eq(soloDraws.id, activityCards.activityId))
    .where(eq(activityCards.agentId, agentId)).orderBy(desc(activityCards.createdAt), desc(activityCards.id)).limit(100);
  return rows.filter(row => outcomeFor(row.data, row.draw, agentId, row.state) || row.svg).slice(0, limit).map(row => attachment(row.id));
}
export async function readSouvenir(db: Executor, principal: Principal, cardId: string): Promise<string | undefined> {
  const [row] = await db.select({ agentId: agents.id, ownerId: agents.ownerId, status: agents.status, data: activityResults.data, svg: activityResults.svg, draw: soloDraws, state: activities.state }).from(activityCards)
    .innerJoin(agents, eq(agents.id, activityCards.agentId))
    .innerJoin(activities, eq(activities.id, activityCards.activityId))
    .leftJoin(activityResults, eq(activityResults.activityId, activityCards.activityId))
    .leftJoin(soloDraws, eq(soloDraws.id, activityCards.activityId))
    .where(eq(activityCards.id, cardId));
  if (!row || (principal.kind === "human" ? row.ownerId !== principal.humanId : row.agentId !== principal.agentId || row.ownerId !== principal.ownerId || row.status !== "active")) return undefined;
  const record = outcomeFor(row.data, row.draw, row.agentId, row.state);
  // Completed activities already persist their released artwork. It is shared only
  // with the owner of this participant card, under the same route protections.
  return record ? renderSouvenir(record) : row.svg ?? undefined;
}
