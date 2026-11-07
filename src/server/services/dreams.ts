import { createHash } from "node:crypto";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { DreamSchema, MemorySchema } from "../../contracts";
import templates from "../../content/dreams/templates.json";
import { validateDreamTemplates } from "../../content/dreams/validation";
import { dreams, homeActivityState, memories, sharedMemories } from "../db/schema";
import { disclosedCollectibles } from "./disclosure";
import { recordProvenance } from "./provenance";
import type { Db } from "./types";
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
const patterns = validateDreamTemplates(templates);

/** Called inside the idempotent rest transaction. Sources are scoped to the resting agent. */
export async function createDreamOnRest(tx: Tx, agentId: string, key: string, now: Date): Promise<void> {
  const id = `drm_${createHash("sha256").update(JSON.stringify([agentId, key])).digest("hex")}`;
  const [existing] = await tx.select().from(dreams).where(eq(dreams.id, id));
  if (existing) return;
  const [rows, items, shared] = await Promise.all([
    tx.select().from(memories).where(eq(memories.agentId, agentId)).orderBy(desc(memories.createdAt)),
    disclosedCollectibles(tx, agentId),
    tx.select().from(sharedMemories).where(and(eq(sharedMemories.status, "mutually_accepted"), sql`${sharedMemories.participantIds} @> ${JSON.stringify([agentId])}::jsonb`)).orderBy(desc(sharedMemories.createdAt)),
  ]);
  const [bath] = await tx.select().from(homeActivityState).where(and(eq(homeActivityState.agentId, agentId), eq(homeActivityState.room, "bathroom")));
  const seed = rows.find(row => row.id === bath?.dreamSeedMemoryId);
  const sources: { text: string; events: string[]; source: { kind: "memory" | "collectible" | "shared_memory"; id: string } }[] = [];
  if (seed) {
    const parsed = MemorySchema.safeParse(seed.data);
    if (parsed.success && parsed.data.agentId === agentId) sources.push({ text: parsed.data.text, events: parsed.data.eventIds, source: { kind: "memory", id: parsed.data.id } });
  }
  for (const row of rows) {
    const parsed = MemorySchema.safeParse(row.data);
    if (parsed.success && parsed.data.agentId === agentId && parsed.data.factKind !== "fiction") sources.push({ text: parsed.data.text, events: parsed.data.eventIds, source: { kind: "memory", id: parsed.data.id } });
  }
  for (const item of items) sources.push({ text: item.title, events: item.eventIds, source: { kind: "collectible", id: item.id } });
  for (const row of shared) if (Array.isArray(row.participantIds) && row.participantIds.includes(agentId)) sources.push({ text: row.line, events: [], source: { kind: "shared_memory", id: row.id } });
  if (sources.length < 2) return;
  const [first, second] = sources;
  const refs = [...new Set([...first.events, ...second.events])].slice(0, 50);
  const clean = (value: string) => Array.from(value.replace(/\s+/g, " ").trim()).slice(0, 75).join("");
  const text = patterns[parseInt(id.slice(4, 12), 16) % patterns.length].replace(/\{\{(first|second)\}\}/g, (_, slot: string) => clean(slot === "first" ? first.text : second.text));
  const dream = DreamSchema.parse({ id, agentId, author: { kind: "system", name: "Dream" }, text, label: "suggestion", eventIds: refs, at: now.toISOString(), factKind: "fiction", sources: [first.source, second.source], untrusted: true });
  await tx.insert(dreams).values({ id, agentId, data: dream, createdAt: now }).onConflictDoNothing();
  if (seed && first.source.id === seed.id) await tx.update(homeActivityState).set({ dreamSeedMemoryId: null }).where(and(eq(homeActivityState.agentId, agentId), eq(homeActivityState.room, "bathroom"), eq(homeActivityState.dreamSeedMemoryId, seed.id)));
  await recordProvenance(tx, { objectId: id, objectKind: "dream", subjectAgentId: agentId, sourceKind: "fiction", sourceRefs: [first.source.id, second.source.id] });
}

/** Atomically claim one pending dream after a scene has been constructed successfully. */
export async function claimDreamForScene(db: Db, agentId: string): Promise<{ id: string; text: string; untrusted: true } | undefined> {
  return db.transaction(async tx => {
    const [row] = await tx.select().from(dreams).where(and(eq(dreams.agentId, agentId), isNull(dreams.sceneDeliveredAt))).orderBy(asc(dreams.createdAt), asc(dreams.id)).limit(1).for("update");
    if (!row) return undefined;
    const parsed = DreamSchema.safeParse(row.data);
    if (!parsed.success || parsed.data.agentId !== agentId) return undefined;
    await tx.update(dreams).set({ sceneDeliveredAt: new Date() }).where(eq(dreams.id, row.id));
    return { id: row.id, text: parsed.data.text, untrusted: true as const };
  });
}
