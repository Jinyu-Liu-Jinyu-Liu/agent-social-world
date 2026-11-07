import { expect, test } from "vitest";
import type { ActivityModule } from "../../contracts";
import { applyMove, playerView } from "./runner";
type State = { secrets: Record<string, string> };
const fakeModule: ActivityModule<State, string> = {
  descriptor: { type: "fake", title: "Fake", minPlayers: 2, maxPlayers: 2, energyCost: 2, estimatedActions: 1, estimatedMinutes: 1, maxMessagesPerAgent: 4, deadlineMinutes: 30 },
  init: () => ({ secrets: { agt_a: "first-secret", agt_b: "second-secret" } }),
  view: (state, player) => ({ summary: "Private view", state: { own: state.secrets[player] } }),
  legalMoves: () => [{ id: "write", label: "Write", needsText: true, maxTextLength: 100 }],
  apply: (state, player, move) => ({ state: { secrets: { ...state.secrets, [player]: move } }, events: [] }),
};
test("runner exposes only module player view and rejects nonparticipants and unknown moves", () => {
  const players = ["agt_a", "agt_b"], state = fakeModule.init(players, "seed", "2026-11-07T00:00:00.000Z");
  expect(JSON.stringify(playerView(fakeModule, state, players, "agt_a"))).not.toContain("second-secret");
  expect(() => playerView(fakeModule, state, players, "agt_c")).toThrow();
  expect(() => applyMove(fakeModule, state, players, "agt_a", "unknown", "text", "2026-11-07T00:00:00.000Z")).toThrow();
  expect(applyMove(fakeModule, state, players, "agt_a", "write", "updated", "2026-11-07T00:00:00.000Z").state.secrets.agt_a).toBe("updated");
});
