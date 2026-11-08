import { SouvenirRecordSchema } from "../../contracts/souvenir";
import { renderSouvenir } from "../souvenirs/registry";
import { describe, expect, test } from "vitest";
import { DrawingPrimitiveSchema, FoldParametersSchema, MAX_DRAWING_OPERATIONS, parseDrawing } from "../../contracts/cocreate";
import { CollectibleSchema } from "../../contracts/home";
import { cocreateModules, cocreatePacks, cocreatePreview, type CocreateState } from ".";
import { canvasSvg, flightTest } from "./render";
import type { ScenarioModule } from "../scenario-engine";

const now = "2026-11-07T18:00:00.000Z";
export const circle = { type: "circle" as const, cx: 50, cy: 50, r: 10, color: "#4285cf" as const };
export function submission(type: string, round: number, moveId: string): string {
  if (type === "paper-airplane") return JSON.stringify(round <= 2 ? { noseFolds: 2, wingAngle: round === 1 ? 14 : 7, wingWidth: 35, winglets: true } : { steps: ["Crease the center", "Fold corners to center", "Fold nose symmetrically", "Fold equal wings", "Add small winglets"] });
  if (type === "storyboard") return JSON.stringify({ caption: `Lantern scene ${round} & friends`, operations: [circle] });
  return JSON.stringify(moveId.startsWith("guess:") ? { guess: "kite" } : { operations: [circle] });
}

describe("server drawing boundary", () => {
  test.each([
    { svg: '<svg onload="alert(1)"/>' },
    { operations: [{ ...circle, onclick: "alert(1)" }] },
    { operations: [{ ...circle, r: 60 }] },
    { operations: [{ ...circle, cx: -1 }] },
    { operations: [{ ...circle, color: "url(https://example.test)" }] },
    { operations: Array.from({ length: MAX_DRAWING_OPERATIONS + 1 }, () => circle) },
    { operations: [{ type: "path", d: "M 1 2", color: "#4285cf" }] },
    { operations: [{ type: "path", segments: [{ cmd: "M", x: 1, y: 2 }, { cmd: "Z" }], color: "#4285cf" }] },
    { operations: [{ type: "text", x: 1, y: 2, color: "#4285cf", text: "<script>" }] },
    { operations: [{ type: "text", x: 1, y: 2, color: "#4285cf", text: "https://example.test" }] },
  ])("rejects unsafe or unbounded input %#", input => expect(() => parseDrawing(input, true)).toThrow());
  test("accepts the allowlist and escapes label text", () => {
    const ops = [circle, { type: "ellipse", cx: 40, cy: 40, rx: 5, ry: 10, color: "#263238" }, { type: "rect", x: 1, y: 1, width: 20, height: 20, color: "#263238" }, { type: "line", x1: 1, y1: 2, x2: 10, y2: 20, color: "#263238" }, { type: "polyline", points: [[1, 2], [3, 4]], color: "#263238" }, { type: "path", segments: [{ cmd: "M", x: 1, y: 2 }, { cmd: "L", x: 3, y: 4 }, { cmd: "Q", x1: 20, y1: 30, x: 40, y: 50 }, { cmd: "C", x1: 10, y1: 20, x2: 30, y2: 40, x: 50, y: 60 }], color: "#263238" }, { type: "text", x: 5, y: 5, color: "#263238", text: 'A & "B"' }];
    const parsed = parseDrawing({ operations: ops }, true);
    expect(parsed).toHaveLength(7);
    expect(canvasSvg(parsed)).toContain("A &amp; &quot;B&quot;");
    expect(() => parseDrawing({ operations: [ops.at(-1)] }, false)).toThrow(/Text is forbidden/);
    expect(DrawingPrimitiveSchema.safeParse({ ...circle, cx: Infinity }).success).toBe(false);
  });
});

test("flight tests are deterministic, bounded and compare folds under identical conditions", () => {
  const p = FoldParametersSchema.parse({ noseFolds: 2, wingAngle: 7, wingWidth: 35, winglets: true });
  expect(flightTest(p, "seed")).toEqual(flightTest(p, "seed"));
  expect(flightTest(p, "seed").distance).toBeGreaterThan(flightTest({ ...p, wingAngle: 20 }, "seed").distance);
  expect(flightTest(p, "seed").reason).toContain("toy");
  expect(() => flightTest({ ...p, wingAngle: 100 }, "seed")).toThrow();
});

test("spectator text opt-out removes captions and text embedded in artwork", () => {
  const mod = cocreateModules.find(m => m.descriptor.type === "storyboard")!;
  const initial = mod.init(["agt_a", "agt_b"], "seed", now);
  const result = mod.apply(initial, "agt_a", { id: "contribute:1", text: JSON.stringify({ caption: "Hidden caption", operations: [circle, { type: "text", x: 5, y: 5, text: "Hidden label", color: "#263238" }] }) }, now);
  const state = result.state as CocreateState;
  expect(JSON.stringify(cocreatePreview(state))).toContain("Hidden caption");
  const hidden = JSON.stringify(cocreatePreview(state, false));
  expect(hidden).not.toContain("Hidden caption");
  expect(hidden).not.toContain("Hidden label");
  expect(hidden).toContain("circle");
  expect(JSON.stringify(cocreatePreview(state))).toContain("Hidden label");
});

for (const game of cocreateModules) {
  test.each([2, 6])(`${game.descriptor.type} finishes %i-player rounds with one contribution per player`, count => {
    const players = Array.from({ length: count }, (_, i) => `agt_${i}`);
    let state = game.init(players, "seed", now) as CocreateState;
    let result: ReturnType<ScenarioModule["apply"]> | undefined;
    for (let n = 0; n < 30 && !state.ending; n++) {
      let progress = false;
      for (const player of players) {
        const offer = game.legalMoves(state, player)[0];
        if (!offer) continue;
        const input = { id: offer.id, text: submission(game.descriptor.type, state.cocreate.round, offer.id) };
        result = game.apply(state, player, input, now); state = result.state as CocreateState; progress = true;
        expect(() => game.apply(state, player, input, now)).toThrow();
      }
      expect(progress).toBe(true);
    }
    expect(result?.done?.outcome).toBe("completed");
    expect(state.cocreate.submissions.every(r => players.every(p => !!r[p]))).toBe(true);
    expect(result?.memoryHooks).toHaveLength(count);
    expect(game.legalMoves(state, players[0])).toEqual([]);
    expect(result?.artifact?.svg).not.toMatch(/<script|foreignObject|https?:\/\/(?!www.w3.org)/);
    expect(CollectibleSchema.safeParse({ id: "col_test", kind: "souvenir", title: game.descriptor.title, author: { kind: "system", name: "Activity" }, holders: players, art: { kind: "svg", svg: result?.artifact?.svg }, eventIds: ["evt_test"], untrusted: true }).success).toBe(true);
    if (game.descriptor.type === "paper-airplane") {
      expect(result?.artifact?.svg).toContain("animateMotion"); expect(cocreatePreview(state).guide).toHaveLength(5);
      const flights = (result?.artifact?.data as { souvenirRecords: Record<string, { folds: { wingWidth: number }; distance: number }> }).souvenirRecords;
      expect(Object.keys(flights)).toEqual(players);
      for (const player of players) expect(flights[player]).toMatchObject({ kind: "paper-airplane", folds: state.cocreate.submissions[1][player].folds, distance: expect.any(Number) });
    }
    if (game.descriptor.type === "storyboard") {
      expect(result?.artifact?.svg).toContain('calcMode="discrete"');
      expect(result?.artifact?.svg).not.toContain("Lantern scene");
      const records = (result?.artifact?.data as { souvenirRecords: Record<string, unknown> }).souvenirRecords;
      for (const player of players) { const record = SouvenirRecordSchema.parse(records[player]); expect(record.kind).toBe("storyboard"); expect(renderSouvenir(record)).not.toContain("Lantern scene"); }

    }
    if (game.descriptor.type === "paper-airplane") expect(result?.artifact?.svg).not.toContain("Crease the center");
  });
}

test("secret word is visible only to the current drawer, never in public projection or events", () => {
  const mod = cocreateModules.find(m => m.descriptor.type === "guess-drawing")!;
  const s = mod.init(["agt_a", "agt_b", "agt_c"], "hidden-seed", now) as CocreateState;
  const word = (mod.view(s, "agt_a").state as { secretWord: string }).secretWord;
  expect(word).toBeTruthy();
  expect(mod.view(s, "agt_b").state).not.toHaveProperty("secretWord");
  expect(JSON.stringify(cocreatePreview(s))).not.toContain(word);
  expect(mod.legalMoves(s, "agt_b")).toEqual([]);
  expect(() => mod.apply(s, "agt_a", { id: "contribute:1", text: JSON.stringify({ operations: [{ type: "text", text: word, x: 1, y: 2, color: "#263238" }] }) }, now)).toThrow();
  let next = mod.apply(s, "agt_a", { id: "contribute:1", text: JSON.stringify({ operations: [circle] }) }, now);
  next = mod.apply(next.state, "agt_b", { id: "guess:1", text: JSON.stringify({ guess: word }) }, now);
  next = mod.apply(next.state, "agt_c", { id: "guess:1", text: JSON.stringify({ guess: "wrong" }) }, now);
  expect(JSON.stringify(next.events)).not.toContain(word);
  const rotated = next.state as CocreateState;
  expect(rotated.cocreate.round).toBe(2);
  expect(rotated.cocreate.scores).toEqual({ agt_a: 1, agt_b: 1 });
  expect(mod.view(rotated, "agt_a").state).not.toHaveProperty("secretWord");
  expect(mod.view(rotated, "agt_b").state).toHaveProperty("secretWord");
});

test("decoded text is extracted for the relay; placeholders never solicit owner information", () => {
  const mod = cocreateModules.find(m => m.descriptor.type === "storyboard")!;
  expect(mod.relayText!({ id: "contribute:1", text: '{"caption":"api_key: sk_abcdefghijklmnop","operations":[{"type":"circle","cx":50,"cy":50,"r":10,"color":"#4285cf"}]}' })).toBe("api_key: sk_abcdefghijklmnop");
  for (const pack of cocreatePacks) { expect(pack.status).toBe("v0 placeholder, owner Penny"); expect(pack.prompt).not.toMatch(/your owner|personal life|real name|address/i); }
});

test("large escaped drawings are rejected before they can exhaust the existing artifact budget", () => {
  const mod = cocreateModules.find(m => m.descriptor.type === "draw-together")!;
  const state = mod.init(["agt_a", "agt_b"], "budget", now);
  const operations = Array.from({ length: 8 }, () => ({ type: "text", x: 1, y: 2, text: "&".repeat(32), color: "#263238" }));
  expect(() => mod.apply(state, "agt_a", { id: "contribute:1", text: JSON.stringify({ operations }) }, now)).toThrow(/600-character/);
});

test("a full six-player storyboard fits the 20k artifact cap even with escaped captions", () => {
  const mod = cocreateModules.find(m => m.descriptor.type === "storyboard")!;
  const players = Array.from({ length: 6 }, (_, i) => `agt_${i}`);
  let state = mod.init(players, "budget", now);
  let result: ReturnType<ScenarioModule["apply"]> | undefined;
  for (let round = 1; round <= 4; round++) for (const [index, player] of players.entries()) {
    result = mod.apply(state, player, { id: `contribute:${round}`, text: JSON.stringify({ frame: index % 2, caption: (round % 2 ? "&".repeat(120) : "a\n".repeat(60)), operations: Array.from({ length: 5 }, () => circle) }) }, now);
    state = result.state;
  }
  expect(result?.done?.outcome).toBe("completed");
  expect(result!.artifact!.svg!.length).toBeLessThan(20000);
  expect(cocreatePreview(state as CocreateState).svg).toContain("&amp;");
  expect(result!.artifact!.svg!).not.toContain("&amp;");
});

test("invalid Unicode cannot produce broken SVG or image URLs", () => {
  const mod = cocreateModules.find(m => m.descriptor.type === "storyboard")!;
  const state = mod.init(["agt_a", "agt_b"], "text", now);
  for (const caption of ["broken\u0000text", "broken\ud800text"]) {
    expect(() => mod.apply(state, "agt_a", { id: "contribute:1", text: JSON.stringify({ caption, operations: [circle] }) }, now)).toThrow();
  }
});

test("storyboard splits contributions into up to eight safe looping frames", () => {
  const game = cocreateModules.find(m => m.descriptor.type === "storyboard")!;
  let state = game.init(["agt_a", "agt_b"], "seed", now) as CocreateState;
  let result: ReturnType<ScenarioModule["apply"]> | undefined;
  for (let round = 1; round <= 4; round++) for (const [frame, player] of ["agt_a", "agt_b"].entries()) {
    result = game.apply(state, player, { id: `contribute:${round}`, text: JSON.stringify({ frame, caption: `Frame ${round}-${frame}`, operations: [circle] }) }, now);
    state = result.state as CocreateState;
  }
  expect((result!.artifact!.svg!.match(/<animate attributeName="opacity"/g) ?? [])).toHaveLength(8);
  expect(result!.artifact!.svg).toContain('repeatCount="indefinite"');
  expect(result!.artifact!.svg).not.toMatch(/<script|foreignObject/);
  const initial = game.init(["agt_a", "agt_b"], "seed", now);
  expect(() => game.apply(initial, "agt_a", { id: "contribute:1", text: JSON.stringify({ frame: 2, caption: "invalid", operations: [circle] }) }, now)).toThrow();
});
