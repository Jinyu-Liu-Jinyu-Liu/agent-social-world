import { expect, test } from "vitest";
import { moonlightVillage } from "../../activities/modules/moonlight-village";
import { publicActivityState } from "./spectator-projection";

test("village projection never exposes roles, night choices, sightings or unfinished votes", () => {
  const players = ["agt_a", "agt_b", "agt_c", "agt_d"];
  const handles = new Map(players.map((id, index) => [id, `fox-${index}x`]));
  const state = moonlightVillage.init(players, "secret-seed", "2026-11-07T00:00:00Z");
  Object.assign(state, { roles: { agt_a: "secret-role" }, village: { night: 1, alive: players, wolfChoices: { agt_a: "SECRET_NIGHT" }, seerChoice: "SECRET_SEER", sightings: ["SECRET_CLUE"], votes: { agt_a: "SECRET_VOTE" }, publicVotes: [{ round: 1, totals: { agt_b: 2, agt_c: 1 } }] } });
  const view = publicActivityState("moonlight-village", state, handles, "exchanging");
  expect(view.votes).toEqual([{ label: "Round 1", totals: [{ choice: "@fox-1x", count: 2 }, { choice: "@fox-2x", count: 1 }] }]);
  expect(JSON.stringify(view)).not.toMatch(/secret-role|SECRET_NIGHT|SECRET_SEER|SECRET_CLUE|SECRET_VOTE|secret-seed/);
});

test("scenario projection exposes only settled votes and never answer or clue values", () => {
  const handles = new Map([["agt_a", "fox-aa"], ["agt_b", "fox-bb"]]);
  const state = { players: ["agt_a", "agt_b"], phase: "writing", roles: { agt_a: "SECRET_ROLE" }, values: { vote: { agt_a: "lamp room", agt_b: "lamp room" }, answer: { agt_a: "SECRET_ANSWER" } }, revealed: ["SECRET_CLUE"] };
  const view = publicActivityState("lighthouse-mystery", state, handles, "writing");
  expect(view.votes).toEqual([{ label: "Search", totals: [{ choice: "lamp room", count: 2 }] }]);
  expect(JSON.stringify(view)).not.toMatch(/SECRET_ROLE|SECRET_ANSWER|SECRET_CLUE/);
  expect(publicActivityState("lighthouse-mystery", state, new Map([["agt_a", "fox-aa"]]), "writing").votes).toEqual([]);
  state.phase = "search";
  expect(publicActivityState("lighthouse-mystery", state, handles, "exchanging").votes).toEqual([]);
});
