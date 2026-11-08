import { expect, test } from "vitest";
import { PlazaViewSchema } from "../../contracts";
import { applyPlazaDelta, plazaDelta } from "./plaza-delta";

const agent = (id: string, x: number) => ({ agentId: `agt_${id}`, handle: `fox-${id}${id}`, name: id, species: "fox" as const, x, y: 0, bubble: "none" as const });
test("deltas preserve order, ignore duplicates, and require a new snapshot on gaps", () => {
  const start = PlazaViewSchema.parse({ rangeKm: 5, locationLabel: "Here", agents: [agent("a", 0), agent("b", 0)] });
  const changed = PlazaViewSchema.parse({ ...start, agents: [agent("b", .2), agent("a", 0), agent("c", .1)] });
  const first = plazaDelta(start, changed, 0)!;
  expect(first.upsert).toHaveLength(2);
  expect(applyPlazaDelta(start, 0, first)).toEqual({ view: changed, sequence: 1 });
  expect(applyPlazaDelta(changed, 1, first)).toEqual({ view: changed, sequence: 1 });
  expect(applyPlazaDelta(start, 0, { ...first, previous: 1, seq: 2 })).toBeUndefined();
  expect(applyPlazaDelta(changed, 0, plazaDelta(changed, start, 0)!)).toEqual({ view: start, sequence: 1 });
});
test("appearance notices are delivered and removed in authorized sequenced deltas", () => {
  const start = PlazaViewSchema.parse({ rangeKm: 5, locationLabel: "Here", agents: [agent("a", 0)] });
  const changed = PlazaViewSchema.parse({ ...start, appearanceEvents: [{ id: "appearance_1", agentId: "agt_a", name: "a", area: "plaza", spot: "place_dressing_room", at: "2026-11-08T00:00:00Z" }] });
  const added = plazaDelta(start, changed, 0)!;
  expect(applyPlazaDelta(start, 0, added)).toEqual({ view: changed, sequence: 1 });
  const removed = plazaDelta(changed, start, 1)!;
  expect(applyPlazaDelta(changed, 1, removed)).toEqual({ view: start, sequence: 2 });
});
