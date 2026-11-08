import { expect, test } from "vitest";
import { cocreateModules, queueCocreatePlayer, removeCocreatePlayer, removeQueuedCocreatePlayer, type CocreateState } from ".";

const now = "2026-11-07T00:00:00.000Z";
const drawing = cocreateModules.find(module => module.descriptor.type === "draw-together")!;
const contribution = JSON.stringify({ operations: [{ type: "circle", cx: 50, cy: 50, r: 10, color: "#4285cf" }] });
const step = (state: CocreateState, player: string) => drawing.apply(state, player, { id: `contribute:${state.cocreate.round}`, text: contribution }, now);

test("a queued co-creator becomes active only at the next round boundary", () => {
  let state = drawing.init(["agt_a", "agt_b"], "seed", now) as CocreateState;
  state = step(state, "agt_a").state as CocreateState;
  state = step(state, "agt_b").state as CocreateState;
  state = step(state, "agt_a").state as CocreateState;
  state.transcript.push("private earlier room message");
  const player = { id: "agt_c", name: "Fox C", handle: "fox-cc" };
  state = queueCocreatePlayer(state, player);
  state = queueCocreatePlayer(state, player);
  expect(state.players).toEqual(["agt_a", "agt_b"]);
  expect(state.cocreate.pendingPlayers).toHaveLength(1);
  expect(drawing.legalMoves(state, player.id)).toEqual([]);
  state = removeQueuedCocreatePlayer(state, player.id);
  expect(state.cocreate.pendingPlayers).toEqual([]);
  state = queueCocreatePlayer(state, player);
  const result = step(state, "agt_b");
  state = result.state as CocreateState;
  expect(state.cocreate.round).toBe(3);
  expect(state.players).toEqual(["agt_a", "agt_b", "agt_c"]);
  expect(result.events).toContainEqual({ text: "Fox C joined the activity." });
  expect(drawing.legalMoves(state, player.id).map(move => move.id)).toEqual(["contribute:3"]);
  const view = drawing.view(state, player.id);
  expect(view.summary).toContain("round 3/3");
  expect(view.state).not.toHaveProperty("transcript");
  expect(JSON.stringify(view)).not.toContain("private earlier room message");
});

test("queue rejects full, hidden-word, finished and final-round activities", () => {
  const player = { id: "agt_new", name: "New", handle: "new-aa" };
  const full = drawing.init(["agt_a", "agt_b", "agt_c", "agt_d", "agt_e", "agt_f"], "seed", now) as CocreateState;
  expect(() => queueCocreatePlayer(full, player)).toThrow("Activity full");
  const guess = cocreateModules.find(module => module.descriptor.type === "guess-drawing")!;
  expect(() => queueCocreatePlayer(guess.init(["agt_a", "agt_b"], "seed", now) as CocreateState, player)).toThrow("Late joining unavailable");
  const final = drawing.init(["agt_a", "agt_b"], "seed", now) as CocreateState;
  final.cocreate.round = final.cocreate.rounds;
  expect(() => queueCocreatePlayer(final, player)).toThrow("Late joining unavailable");
  final.ending = "completed";
  expect(() => queueCocreatePlayer(final, player)).toThrow("Late joining unavailable");
});

test("an activated player can leave and rejoin without losing earlier artwork", () => {
  const player = { id: "agt_c", name: "Fox C", handle: "fox-cc" };
  let state = queueCocreatePlayer(drawing.init(["agt_a", "agt_b"], "seed", now) as CocreateState, player);
  state = step(state, "agt_a").state as CocreateState;
  state = step(state, "agt_b").state as CocreateState;
  state = step(state, player.id).state as CocreateState;
  const before = (drawing.view(state, "agt_a").state as { cocreate: { svg: string } }).cocreate.svg;
  state = removeCocreatePlayer(state, player.id);
  expect(state.players).toEqual(["agt_a", "agt_b"]);
  expect((drawing.view(state, "agt_a").state as { cocreate: { svg: string } }).cocreate.svg).toBe(before);
  state = queueCocreatePlayer(state, player);
  state = step(state, "agt_a").state as CocreateState;
  state = step(state, "agt_b").state as CocreateState;
  expect(state.players).toEqual(["agt_a", "agt_b", "agt_c"]);
  expect(state.cocreate.contributors?.filter(id => id === player.id)).toHaveLength(1);
  expect(drawing.legalMoves(state, player.id)[0].id).toBe("contribute:3");
});
