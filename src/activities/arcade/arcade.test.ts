import { SouvenirRecordSchema } from "../../contracts/souvenir";
import { renderSouvenir } from "../souvenirs/registry";
import { describe, expect, test } from "vitest";
import { arcadeModules, arcadePreview, isArcadeState, simulate, type ArcadeState } from ".";

const at = "2026-11-07T12:00:00.000Z";
describe("arcade simulation", () => {
  for (const game of ["arcade-race", "arcade-stars"] as const) {
    test(`${game} is deterministic, fair under player permutation, and responds to strategy`, () => {
      const strategies = [{ choice: 1, setting: 1 }, { choice: 2, setting: 3 }, { choice: 1, setting: 1 }];
      const result = simulate(game, "seed", strategies, [0, 0, 0]);
      expect(result).toEqual(simulate(game, "seed", strategies, [0, 0, 0]));
      expect(result).toHaveLength(12);
      for (const frame of result) expect(frame.scores[0]).toBe(frame.scores[2]);
      const swapped = simulate(game, "seed", [strategies[1], strategies[0]], [0, 0]);
      expect(swapped.at(-1)?.scores).toEqual([result.at(-1)?.scores[1], result.at(-1)?.scores[0]]);
      expect(result.at(-1)?.scores[0]).not.toBe(result.at(-1)?.scores[1]);
    });
    test(`${game} completes a four-player match with private inputs and replay`, () => {
      const gameModule = arcadeModules.find(m => m.descriptor.type === game)!;
      let state = gameModule.init(["a", "b", "c", "d"], "seed", at) as ArcadeState;
      state.arcade.species = { a: "frog", b: "fox", c: "cat", d: "owl" };
      let result;
      for (let round = 1; round <= 2; round++) {
        for (const player of state.players) {
          const move = gameModule.legalMoves(state, player)[0];
          expect(move.id).toBe(`strategy:${round}`);
          result = gameModule.apply(state, player, { id: move.id, text: JSON.stringify({ choice: 1, setting: 2 }) }, at);
          state = result.state as ArcadeState;
          if (player === "a") expect(JSON.stringify(gameModule.view(state, "b"))).not.toContain('"entries"');
        }
      }
      expect(isArcadeState(state)).toBe(true);
      expect(result?.done?.outcome).toBe("completed");
      expect(state.arcade.replays).toHaveLength(2);
      if (game === "arcade-stars") expect(state.arcade.teamCatches).toBeGreaterThan(0);
      expect(arcadePreview(state).svg).toContain("data:image/png;base64,");
      expect(arcadePreview(state).svg).not.toContain("🐸");
      expect(result?.artifact?.svg).toContain("<animate");
      const records = (result?.artifact?.data as { souvenirRecords: Record<string, unknown> }).souvenirRecords;
      const own = SouvenirRecordSchema.parse(records.a); expect(own.kind).toBe("arcade");
      expect(renderSouvenir(own)).toContain("<animate");

      expect(gameModule.legalMoves(state, "a")).toEqual([]);
    });
  }
  test("rejects invalid strategies and duplicate players", () => {
    const gameModule = arcadeModules[0];
    expect(() => gameModule.init(["a", "a"], "seed", at)).toThrow();
    const state = gameModule.init(["a", "b"], "seed", at);
    expect(() => gameModule.apply(state, "a", { id: "strategy:1", text: '{"choice":4,"setting":2}' }, at)).toThrow();
  });
});
