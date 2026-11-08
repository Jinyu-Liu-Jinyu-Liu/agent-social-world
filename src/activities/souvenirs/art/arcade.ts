import { Art, box, ell, poly, R, seeded } from "./pixel";

const W = 106, H = 102, SCREEN = { x: 11, y: 13, w: 84, h: 56 };
export type ArcadeFrame = { tick: number; position: number; score: number; event: number };
export type ArcadeRun = { game: "arcade-race" | "arcade-stars"; score: number; frames: readonly ArcadeFrame[] };
/** Both games top out around 80 points per match, so each coin is worth about 8. */
const POINTS_PER_COIN = 8, MAX_COINS = 11;
const RACE_LENGTH = 75;

function cabinet(art: Art, run: ArcadeRun) {
  art.gradient(0, 0, W, H, ["bark", "wood0", "wood1", "wood2"]);
  art.obj(box(3, 2, 100, 7), R.gold, "v", 0.25, "umber");
  for (let x = 8; x < 100; x += 8) { art.set(x, 5, "white"); art.set(x + 1, 5, "cream2"); }
  art.obj(box(8, 10, 90, 62), ["umber", "bark", "wood0"], "v", 0, "ink");
  art.rect(SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h, "navy0");
  art.gradient(SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h, ["dusk", "slate", "navy0", "navy0"]);
  const rng = seeded(`${run.game}:screen`);
  for (let i = 0; i < 34; i++) art.set(SCREEN.x + rng.int(1, SCREEN.w - 2), SCREEN.y + rng.int(1, SCREEN.h - 2), i % 4 ? "navy4" : "cream2");
  art.obj(poly([[4, 76], [102, 76], [105, 100], [1, 100]]), R.oak, "v", 0.05, "umber");
  art.fill(ell(19, 87, 2.4), "red1"); art.line(19, 85, 19, 80, "umber"); art.obj(ell(19, 79, 3), R.red);
  art.obj(ell(87, 86, 3.4), R.red); art.obj(ell(76, 90, 3.4), R.gold); art.obj(ell(92, 92, 2.6), R.teal);
  art.fill(box(34, 78, 38, 20), "umber"); art.rect(35, 79, 36, 18, "bark");
  const coins = Math.max(0, Math.min(MAX_COINS, Math.ceil(run.score / POINTS_PER_COIN)));
  for (let i = 0; i < coins; i++) { const col = i % 6, row = Math.floor(i / 6); art.obj(ell(39 + col * 6, 92 - row * 8, 2.4), R.gold, "ball", 0.15); }
}
function race(art: Art, frames: readonly ArcadeFrame[]) {
  const y0 = SCREEN.y + 28, xFor = (p: number) => SCREEN.x + 4 + Math.min(1, p / RACE_LENGTH) * (SCREEN.w - 8);
  art.rect(SCREEN.x, y0 - 8, SCREEN.w, 16, "plum1"); art.rect(SCREEN.x, y0 - 8, SCREEN.w, 1, "gold2"); art.rect(SCREEN.x, y0 + 7, SCREEN.w, 1, "gold2");
  for (let x = SCREEN.x; x < SCREEN.x + SCREEN.w; x += 8) art.rect(x, y0, 4, 1, "plum2");
  const fx = SCREEN.x + SCREEN.w - 4;
  for (let b = 0; b < 16; b++) for (let a = 0; a < 4; a++) art.set(fx + a - 1, y0 - 8 + b, (Math.floor(a / 2) + Math.floor(b / 2)) % 2 ? "white" : "umber");
  let previous = 0;
  for (const frame of frames) {
    const x = xFor(frame.position), speed = frame.position - previous;
    art.line(xFor(previous), y0 + 3, x, y0 + 3, speed >= 5 ? "gold2" : speed >= 3 ? "cream1" : "red2");
    art.rect(Math.round(x), y0 + 2, 1, 3, "white");
    previous = frame.position;
  }
}
function stars(art: Art, frames: readonly ArcadeFrame[]) {
  const columns = [SCREEN.x + 18, SCREEN.x + 42, SCREEN.x + 66], rowH = (SCREEN.h - 10) / Math.max(1, frames.length);
  for (const x of columns) for (let y = SCREEN.y + 2; y < SCREEN.y + SCREEN.h - 8; y += 2) art.set(x, y, "plum0");
  frames.forEach((frame, i) => {
    const y = Math.round(SCREEN.y + 3 + i * rowH), cx = columns[Math.max(0, Math.min(2, frame.event - 1))], px = columns[Math.max(0, Math.min(2, frame.position - 1))];
    // The replay's first tick has no earlier score to compare, so it stays a neutral star.
    const caught = i > 0 && frame.score > frames[i - 1].score;
    if (i) { const prev = frames[i - 1], ox = columns[Math.max(0, Math.min(2, prev.position - 1))]; art.line(ox, y - rowH, px, y, "teal1"); }
    art.set(px, y, "navy6");
    if (caught) { art.spark(cx, y, "gold2", 2); art.set(cx, y, "white"); art.glow(cx + 0.5, y + 0.5, 6, 0.7); } else art.spark(cx, y, i === 0 ? "cream2" : "stone1", 1);
  });
  art.rect(SCREEN.x, SCREEN.y + SCREEN.h - 7, SCREEN.w, 7, "plum1"); art.rect(SCREEN.x, SCREEN.y + SCREEN.h - 8, SCREEN.w, 1, "gold2");
}
/** Arcade keepsake: the viewer's own recorded run. Coins stand in for the final score, without digits. */
export function drawArcade(run: ArcadeRun): { art: Art; spritePath: { x: number; y: number }[] } {
  const art = new Art(W, H, "wood1");
  cabinet(art, run);
  if (run.game === "arcade-race") race(art, run.frames); else stars(art, run.frames);
  art.glow(SCREEN.x + 16, SCREEN.y + 8, 40, 0.28);
  const racing = run.game === "arcade-race", restY = racing ? SCREEN.y + 28 - 30 : SCREEN.y + SCREEN.h - 34;
  const xFor = (position: number) => Math.round(racing ? SCREEN.x + 4 + Math.min(1, position / RACE_LENGTH) * (SCREEN.w - 8) - 24 : SCREEN.x + [18, 42, 66][Math.max(0, Math.min(2, position - 1))] - 24);
  // One point per recorded tick; the pet hops only on a tick whose score really went up.
  const spritePath = run.frames.map((frame, i) => ({ x: xFor(frame.position), y: restY - (!racing && i > 0 && frame.score > run.frames[i - 1].score ? 3 : 0) }));
  return { art, spritePath: spritePath.length ? spritePath : [{ x: xFor(racing ? 0 : 2), y: restY }] };
}
