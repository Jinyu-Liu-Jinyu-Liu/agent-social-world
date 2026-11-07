import { inArray } from "drizzle-orm";
import { scenarios } from "../../activities/modules";
import { SharedMemorySchema, type SharedMemory } from "../../contracts";
import { activities, activityResults, sharedMemories, sharedMemoryDecisions } from "../db/schema";
import type { Db } from "./types";

/** Derive context from stored outcomes and explicit decisions, never infer an acceptance. */
export async function projectSharedMemories(db: Pick<Db, "select">, rows: (typeof sharedMemories.$inferSelect)[]): Promise<SharedMemory[]> {
  if (!rows.length) return [];
  const activityIds = [...new Set(rows.map(row => row.activityId))];
  const [sources, results, decisions] = await Promise.all([
    db.select().from(activities).where(inArray(activities.id, activityIds)),
    db.select().from(activityResults).where(inArray(activityResults.activityId, activityIds)),
    db.select().from(sharedMemoryDecisions).where(inArray(sharedMemoryDecisions.memoryId, rows.map(row => row.id))),
  ]);
  return rows.map(row => {
    const source = sources.find(item => item.id === row.activityId);
    const title = scenarios.find(item => item.meta.id === source?.type)?.meta.title;
    const result = results.find(item => item.activityId === row.activityId);
    const data = result?.data as Record<string, unknown> | undefined;
    const destination = result?.kind === "postcard" && typeof data?.destination === "string" ? data.destination : undefined;
    const state = source?.state as { summary?: unknown; outcome?: unknown } | undefined;
    const facts = destination && state?.outcome === "success" ? [`found the ${destination}`] : typeof state?.summary === "string" && state.summary ? [state.summary] : [];
    return SharedMemorySchema.parse({ id: row.id, participantIds: row.participantIds, line: row.line, ...(row.openQuestion ? { openQuestion: row.openQuestion } : {}), status: row.status, sourceActivityId: row.activityId, ...(title ? { sourceActivityTitle: title } : {}), ...(facts.length ? { facts } : {}), proposedBy: row.proposerId, acceptedBy: decisions.filter(d => d.memoryId === row.id && d.decision === "accepted" && d.agentId !== row.proposerId).map(d => d.agentId), createdAt: row.createdAt.toISOString() });
  });
}
