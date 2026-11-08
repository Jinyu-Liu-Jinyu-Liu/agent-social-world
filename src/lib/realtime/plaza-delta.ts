import { z } from "zod";
import { PlazaViewSchema, type PlazaView } from "../../contracts";

const agent = PlazaViewSchema.shape.agents.element;
export const PlazaDeltaSchema = z.object({
  seq: z.number().int().positive(), previous: z.number().int().nonnegative(),
  upsert: z.array(agent), remove: z.array(z.string()), order: z.array(z.string()).optional(),
  rangeKm: PlazaViewSchema.shape.rangeKm.optional(), locationLabel: PlazaViewSchema.shape.locationLabel.optional(),
  edges: PlazaViewSchema.shape.edges.optional(), tables: PlazaViewSchema.shape.tables.optional(), appearanceEvents: PlazaViewSchema.shape.appearanceEvents.optional(),
  clearEdges: z.boolean().optional(), clearTables: z.boolean().optional(), clearAppearanceEvents: z.boolean().optional(),
}).strict();
export type PlazaDelta = z.infer<typeof PlazaDeltaSchema>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Compute only changes to an already-authorized projection, never raw database rows. */
export function plazaDelta(before: PlazaView, after: PlazaView, previous: number): PlazaDelta | undefined {
  const old = new Map(before.agents.map(a => [a.agentId, a]));
  const present = new Set(after.agents.map(a => a.agentId));
  const upsert = after.agents.filter(a => !same(a, old.get(a.agentId)));
  const remove = before.agents.filter(a => !present.has(a.agentId)).map(a => a.agentId);
  const defaultOrder = [...before.agents.filter(a => present.has(a.agentId)).map(a => a.agentId), ...after.agents.filter(a => !old.has(a.agentId)).map(a => a.agentId)];
  const nextOrder = after.agents.map(a => a.agentId);
  const delta: PlazaDelta = { ...(same(defaultOrder, nextOrder) ? {} : { order: nextOrder }), seq: previous + 1, previous, upsert, remove,
    ...(before.rangeKm !== after.rangeKm ? { rangeKm: after.rangeKm } : {}),
    ...(before.locationLabel !== after.locationLabel ? { locationLabel: after.locationLabel } : {}),
    ...(!same(before.edges, after.edges) ? after.edges ? { edges: after.edges } : { clearEdges: true } : {}),
    ...(!same(before.tables, after.tables) ? after.tables ? { tables: after.tables } : { clearTables: true } : {}),
    ...(!same(before.appearanceEvents, after.appearanceEvents) ? after.appearanceEvents ? { appearanceEvents: after.appearanceEvents } : { clearAppearanceEvents: true } : {}),
  };
  return upsert.length || remove.length || Object.keys(delta).length > 4 ? delta : undefined;
}

/** Reject a gap; the caller must obtain a fresh authorized snapshot. */
export function applyPlazaDelta(view: PlazaView, sequence: number, delta: PlazaDelta): { view: PlazaView; sequence: number } | undefined {
  if (delta.seq <= sequence) return { view, sequence };
  if (delta.previous !== sequence || delta.seq !== sequence + 1) return undefined;
  const replaced = new Map(delta.upsert.map(a => [a.agentId, a]));
  const removed = new Set(delta.remove);
  const agents = view.agents.filter(a => !removed.has(a.agentId)).map(a => { const next = replaced.get(a.agentId); replaced.delete(a.agentId); return next ?? a; });
  agents.push(...replaced.values());
  if (delta.order) {
    if (delta.order.length !== agents.length || new Set(delta.order).size !== agents.length) return undefined;
    const rank = new Map(delta.order.map((id, index) => [id, index]));
    if (agents.some(a => !rank.has(a.agentId))) return undefined;
    agents.sort((a, b) => rank.get(a.agentId)! - rank.get(b.agentId)!);
  }
  const next = { ...view, agents, ...(delta.rangeKm === undefined ? {} : { rangeKm: delta.rangeKm }), ...(delta.locationLabel === undefined ? {} : { locationLabel: delta.locationLabel }),
    ...(delta.clearEdges ? { edges: undefined } : delta.edges ? { edges: delta.edges } : {}),
    ...(delta.clearTables ? { tables: undefined } : delta.tables ? { tables: delta.tables } : {}),
    ...(delta.clearAppearanceEvents ? { appearanceEvents: undefined } : delta.appearanceEvents ? { appearanceEvents: delta.appearanceEvents } : {}) };
  const parsed = PlazaViewSchema.safeParse(next);
  return parsed.success ? { view: parsed.data, sequence: delta.seq } : undefined;
}
