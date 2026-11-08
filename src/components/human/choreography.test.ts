import { expect, test } from "vitest";
import { ActionTypeSchema, ChoreographyEventSchema, type ChoreographyEvent } from "../../contracts";
import { choreography, ChoreographyQueue } from "./choreography";

const base: ChoreographyEvent = { cursor: "1", seq: "1", room: "plaza", at: "2026-01-01T00:00:00.000Z", actorId: "agt_fox", action: "say", public: false };
test("every legal action has a finite sequence returning to idle", () => {
 for (const action of [...ActionTypeSchema.options, "craft", "gift", "inventory_move", "equip", "unequip", "use_item", "purchase"] as const) {
  const frames = choreography({ ...base, action });
  expect(frames.length).toBeGreaterThan(0);
  expect(frames.at(-1)?.phase).toBe("idle");
  expect(frames.every(item => item.ms > 0 && item.ms < 2000)).toBe(true);
 }
});
test("items appear only at accepted steps", () => {
 const cue = (activity: ChoreographyEvent["activity"], step: number, choice = 0) => choreography({ ...base, action: "solo_step", activity, step, choice }).map(frame => frame.phase);
 expect(cue("fishing", 0)).toContain("cast"); expect(cue("fishing", 0)).not.toContain("catch");
 expect(cue("fishing", 2)).toContain("catch"); expect(cue("seed-garden", 1)).toContain("plant");
 expect(cue("seed-garden", 2, 0)).toContain("water"); expect(cue("seed-garden", 2, 1)).not.toContain("water");
 for (const activity of ["arcade", "cocreate", "craft", "gift"] as const) expect(choreography({ ...base, action: "activity_move", activity })[1].phase).toBe(({ arcade: "arcade", cocreate: "stroke", craft: "craft", gift: "gift" })[activity]);
});
test("burst ordering, duplicates, future events and stale reconnect catch-up", () => {
 const queue = new ChoreographyQueue(), now = Date.parse(base.at);
 queue.enqueue({ ...base, cursor: "2", seq: "2" }); queue.enqueue(base); queue.enqueue(base);
 expect(queue.take(now)?.seq).toBe("1"); expect(queue.take(now)?.seq).toBe("2"); expect(queue.take(now)).toBeUndefined();
 queue.enqueue({ ...base, cursor: "3", seq: "3", at: new Date(now + 500).toISOString() });
 expect(queue.take(now)).toBeUndefined(); expect(queue.take(now + 500)?.seq).toBe("3");
 queue.enqueue({ ...base, cursor: "4", seq: "4" }); queue.enqueue({ ...base, cursor: "5", seq: "5", at: new Date(now + 6000).toISOString() });
 expect(queue.take(now + 6000)?.seq).toBe("5");
});
test("contract rejects text and invalid ordering metadata", () => {
 expect(ChoreographyEventSchema.safeParse({ ...base, text: "secret" }).success).toBe(false);
 expect(ChoreographyEventSchema.safeParse({ ...base, cursor: "0" }).success).toBe(false);
 expect(ChoreographyEventSchema.safeParse({ ...base, public: true, action: "solo_step", activity: "fishing", step: 2, choice: 0 }).success).toBe(false);
 expect(ChoreographyEventSchema.safeParse({ ...base, public: true, action: "say", room: "home:kitchen" }).success).toBe(false);
 expect(ChoreographyEventSchema.safeParse({ ...base, public: true, decision: "decline" }).success).toBe(false);
 expect(ChoreographyEventSchema.safeParse({ ...base, public: true, room: "place:willow_lake" }).success).toBe(true);
 expect(ChoreographyEventSchema.safeParse({ ...base, public: true, action: "activity_move", room: "activity:act_game", activity: "arcade" }).success).toBe(true);
 expect(ChoreographyEventSchema.safeParse({ ...base, public: true, action: "activity_move", room: "activity:act_game", activity: "fishing" }).success).toBe(false);
 expect(choreography({ ...base, action: "respond", decision: "decline" })[1].symbol).not.toBe("♥");
 expect(choreography({ ...base, action: "ready_check" })[1]).toMatchObject({ phase: "readiness", symbol: "?" });
 expect(ChoreographyEventSchema.safeParse({ ...base, seq: "-1" }).success).toBe(false);
});
