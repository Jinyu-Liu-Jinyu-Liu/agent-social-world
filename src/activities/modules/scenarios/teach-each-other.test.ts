import { expect, test } from "vitest";
import { createScenarioModule } from "../../scenario-engine";
import { teachEachOther } from "./teach-each-other";

test("both learners complete lessons, questions, quiz and approve the same card", () => {
  const game = createScenarioModule(teachEachOther), players = ["agt_a", "agt_b"], now = "2026-11-07T12:00:00Z";
  let state = game.init(players, "seed", now), result;
  for (let phase = 0; phase < 7; phase++) for (const player of players) {
    const move = game.legalMoves(state, player)[0];
    expect(move).toBeDefined();
    result = game.apply(state, player, { id: move.id, ...(move.needsText ? { text: `${player} contribution ${phase}` } : {}) }, now);
    state = result.state;
  }
  expect(result?.outcome).toBe("success");
  expect(result?.artifact?.svg).toContain("Lesson card");
  expect(result?.artifact?.svg).not.toContain("agt_a contribution");
  expect(game.legalMoves(state, players[0])).toEqual([]);
});
