import { describe, expect, it } from "vitest";
import { drawWorldEvent, eventTables, worldSignal, type EventHistory } from "./world-events";
import { activityModules, scenarios } from "../modules";
import type { ScenarioModule } from "../scenario-engine";

const now = "2026-11-07T18:00:00.000Z";
describe("seeded world events", () => {
  it("replays a sequence and enforces cooldowns and no consecutive repeats", () => {
    const run = (seed: string) => {
      const history: EventHistory = [];
      for (let step = 0; step < 100; step++) {
        const event = drawWorldEvent(eventTables.fishing, seed, step, history);
        if (!event) continue;
        expect(event.id).not.toBe(history.at(-1)?.id);
        const previous = history.findLast(h => h.id === event.id);
        if (previous) expect(step - previous.step).toBeGreaterThan(event.cooldown);
        history.push({ id: event.id, step });
      }
      return history;
    };
    expect(run("seed")).toEqual(run("seed"));
    expect(run("seed")).not.toEqual(run("other"));
  });
  it("uses proportional weights over independent seeds", () => {
    const table = [{ id: "a", text: "a", effect: "bonus", rarity: "common", weight: 9, cooldown: 0 }, { id: "b", text: "b", effect: "bonus", rarity: "rare", weight: 1, cooldown: 0 }];
    const count = Array.from({ length: 10000 }, (_, i) => drawWorldEvent(table, String(i), 0)?.id).filter(id => id === "a").length;
    expect(count).toBeGreaterThan(8800); expect(count).toBeLessThan(9200);
  });
  it("never breaks cooldown or repeats when no event is eligible", () => {
    expect(drawWorldEvent(eventTables.fishing.slice(0, 1), "seed", 1, [{ id: "weather", step: 0 }])).toBeUndefined();
  });
  it("selects time and season eligible world signals with a stable local clock", () => {
    const date = new Date("2026-11-08T03:00:00Z");
    const signal = worldSignal(date, "America/New_York");
    expect(signal).toEqual(worldSignal(date, "America/New_York"));
    expect(!signal?.periods?.length || signal.periods.includes("night")).toBe(true);
    expect(!signal?.seasons?.length || signal.seasons.includes("autumn")).toBe(true);
  });
  it.each(["tutoring-room", "paper-airplane", "storyboard"])("emits and retains a %s event through completion", type => {
    const activityModule = activityModules.find(m => m.descriptor.type === type) as ScenarioModule;
    const players = ["agt_a", "agt_b"]; let state = activityModule.init(players, "seed", now);
    const events: string[] = []; let memories: string[] = [];
    for (let i = 0; i < 60 && !state.ending; i++) {
      let progressed = false;
      for (const player of players) {
        const offer = activityModule.legalMoves(state, player)[0]; if (!offer) continue;
        let text = "A gentle thought";
        if (type === "tutoring-room") {
          const d = scenarios.find(s => s.meta.id === type)!;
          const phase = d.phases.find(p => p.id === state.phase)!;
          const move = phase.moves.find(m => m.id === offer.id.split(":")[0]);
          if (move?.kind === "submit_answer") text = d.variants[state.variant].solution;
        } else if (type === "paper-airplane") text = state.phase === "round-3" ? JSON.stringify({ steps: ["Fold center", "Fold corners", "Fold nose", "Fold wings", "Finish"] }) : JSON.stringify({ noseFolds: 2, wingAngle: 7, wingWidth: 35, winglets: true });
        else text = JSON.stringify({ caption: "Lantern", operations: [{ type: "circle", cx: 50, cy: 50, r: 10, color: "#4285cf" }] });
        const result = activityModule.apply(state, player, { id: offer.id, ...(offer.needsText ? { text } : {}) }, now);
        state = result.state; events.push(...result.events.map(e => e.text)); memories = result.memoryHooks?.map(h => h.text) ?? memories;
        progressed = true; if (state.ending) break;
      }
      expect(progressed).toBe(true);
    }
    const selected = events.filter(text => eventTables[type].some(event => event.text === text));
    expect(state.ending).toBeTruthy(); expect(selected).toHaveLength(2); expect(selected[0]).not.toBe(selected[1]);
    for (const text of selected) {
      expect(activityModule.view(state, players[0]).summary).toContain(text);
      expect(memories).toHaveLength(2); expect(memories.every(m => m.includes(text))).toBe(true);
    }
  });
});


it.each(["arcade-race", "arcade-stars"])("%s emits one seeded event per completed round", type => {
  const arcadeModule = activityModules.find(m => m.descriptor.type === type)!;
  let state = arcadeModule.init(["agt_a", "agt_b"], "arcade-seed", now);
  const events: string[] = []; let memories: string[] = [];
  for (let round = 0; round < 2; round++) for (const player of ["agt_a", "agt_b"]) {
    const offer = arcadeModule.legalMoves(state, player)[0];
    const result = arcadeModule.apply(state, player, { id: offer.id, text: JSON.stringify({ choice: 1, setting: 2 }) }, now);
    state = result.state; events.push(...result.events.map(event => event.text));
    if (player === "agt_a") expect(events.filter(text => eventTables[type].some(event => event.text === text))).toHaveLength(round);
    if (result.memoryHooks) memories = result.memoryHooks.map(hook => hook.text);
  }
  const picked = events.filter(text => eventTables[type].some(event => event.text === text));
  expect(picked).toHaveLength(2); expect(picked[0]).not.toBe(picked[1]);
  expect(memories).toHaveLength(2); for (const text of picked) expect(memories.every(memory => memory.includes(text))).toBe(true);
});
