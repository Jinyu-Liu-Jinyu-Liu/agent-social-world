import type { FoldParameters } from "../../../contracts/cocreate";
import { Art, box, ell, poly, R, seeded } from "./pixel";
import { cloud } from "./sky";

const W = 106, H = 138, SKY = 92, RULER_Y = 87;
/** Twelve toy-model metres or so fit comfortably; a longer record simply leaves the picture. */
const METRES_SHOWN = 15, START_X = 9, PX_PER_M = (W - START_X - 4) / METRES_SHOWN;

function sky(art: Art, seed: string) {
  art.gradient(0, 0, W, SKY, ["cream2", "gold3", "cream1", "navy6", "navy5", "navy4"]);
  const rng = seeded(`${seed}:clouds`);
  art.fill(ell(86, 11, 7), "cream2"); art.fill(ell(86, 11, 5), "white"); art.glow(86, 11, 26, 1);
  for (let i = 0; i < 4; i++) cloud(art, rng.int(10, W - 10), rng.int(16, 42), rng.int(22, 38), ["navy6", "cream1", "cream2", "white"]);
  art.fill(ell(20, 74, 30, 6), "sage3"); art.fill(ell(78, 74, 36, 7), "sage2");
  art.gradient(0, 74, W, RULER_Y - 74, ["leaf2", "leaf3", "leaf4"]);
  for (let i = 0; i < 18; i++) { const x = rng.int(0, W - 1), y = rng.int(76, RULER_Y - 3); art.set(x, y, "leaf1"); art.set(x + 1, y - 1, "leaf6"); }
  art.rect(0, RULER_Y, W, SKY - RULER_Y, "wood2"); art.line(0, RULER_Y, W, RULER_Y, "wood4");
}
function ruler(art: Art) {
  for (let m = 0; m <= METRES_SHOWN; m++) {
    const x = Math.round(START_X + m * PX_PER_M), tall = m % 5 === 0;
    art.rect(x, RULER_Y + 1, 1, tall ? 4 : 2, tall ? "cream2" : "gold3");
  }
}
function trail(art: Art, distance: number, angle: number) {
  const startY = 60, landX = START_X + distance * PX_PER_M, landY = RULER_Y - 2, peakX = START_X + (landX - START_X) * 0.34, peakY = Math.max(14, startY - 14 - Math.min(distance, METRES_SHOWN) * 1.5 - angle * 0.2);
  const at = (t: number): [number, number] => [(1 - t) * (1 - t) * START_X + 2 * (1 - t) * t * peakX + t * t * landX, (1 - t) * (1 - t) * startY + 2 * (1 - t) * t * peakY + t * t * landY];
  const steps = Math.ceil(distance * 9 + 8);
  for (let i = 0; i <= steps; i++) { if (i % 3 === 2) continue; const [x, y] = at(i / steps), sx = Math.round(x), sy = Math.round(y); art.set(sx, sy + 1, "gold0"); art.set(sx, sy, i % 6 < 2 ? "white" : "cream2"); art.set(sx, sy - 1, i % 6 < 2 ? "cream2" : "gold3"); }
  const [endX, endY] = at(1), [px, py] = at(0.94), a = Math.atan2(endY - py, endX - px);
  if (endX < W - 1) {
    const dart = poly([[endX, endY], [endX - Math.cos(a - 0.5) * 12, endY - Math.sin(a - 0.5) * 12], [endX - Math.cos(a) * 7, endY - Math.sin(a) * 7], [endX - Math.cos(a + 0.5) * 12, endY - Math.sin(a + 0.5) * 12]]);
    art.obj(dart, R.paper, "ball", 0.15);
    art.fill(ell(endX, RULER_Y, 6, 1.4), "wood0");
    for (const [dx, dy] of [[-4, -2], [3, -3], [5, -1]] as const) art.set(Math.round(endX + dx), Math.round(RULER_Y + dy), "cream1");
  }
  // Launcher's hand-height post so the start of the measured line is visible.
  art.obj(box(START_X - 3, 62, 3, RULER_Y - 62), R.wood, "h", 0.1); art.obj(box(START_X - 5, 60, 7, 3), R.oak, "v");
}
/** Blueprint of the viewer's real folds: span, nose folds, wing angle and winglets. */
function blueprint(art: Art, f: FoldParameters) {
  art.rect(0, SKY, W, H - SKY, "white");
  for (let x = 2; x < W; x += 6) art.line(x, SKY, x, H, "navy6", 1);
  for (let y = SKY + 2; y < H; y += 6) art.line(0, y, W, y, "navy6", 1);
  art.rect(0, SKY, W, 1, "out");
  const cy = SKY + 23, nose = 66, tail = 12, span = Math.round(f.wingWidth * 0.38), notch = 24;
  const upper = poly([[nose, cy], [tail + 4, cy - span], [tail, cy - span + 2], [notch, cy]]), lower = poly([[nose, cy], [tail + 4, cy + span], [tail, cy + span - 2], [notch, cy]]);
  art.obj(lower, ["cream0", "cream1", "cream2"], "h");
  art.obj(upper, ["cream1", "cream2", "white"], "h", 0.2);
  art.line(notch, cy, nose, cy, "out");
  for (let n = 1; n <= f.noseFolds; n++) { const x = nose - 7 - (n - 1) * 8, reach = (nose - x) * (span / (nose - tail)) * 0.86; art.line(x, cy - reach, nose, cy, "red1"); art.line(x, cy + reach, nose, cy, "red1"); art.line(x, cy - reach, x, cy + reach, "wood2", 1); }
  if (f.winglets) for (const s of [-1, 1]) { const flap = poly([[tail + 4, cy + s * span], [tail, cy + s * (span - 2)], [tail - 3, cy + s * (span + 2)], [tail + 2, cy + s * (span + 4)]]); art.obj(flap, R.red, "v", 0.1); }
  art.line(tail - 4, cy + span + 7, tail - 4, cy - span - 7, "plum2", 1);
  // Front view: wing angle drawn to scale (twice exaggerated so 0 and 20 degrees stay distinct).
  const fx = 89, fy = SKY + 31, rad = (f.wingAngle * 2 * Math.PI) / 180;
  for (const s of [-1, 1]) { const ex = fx + s * 12 * Math.cos(rad), ey = fy - 12 * Math.sin(rad); art.line(fx, fy, ex, ey, "out"); art.line(fx, fy + 1, ex, ey + 1, "cream0"); if (f.winglets) art.line(ex, ey, ex + s, ey - 4, "red1"); }
  art.line(fx, fy, fx, fy + 8, "out");
  for (let a = 0; a <= 1; a += 0.25) { const t = Math.PI / 2 - rad * a; art.set(Math.round(fx + Math.cos(t) * 7), Math.round(fy - Math.sin(t) * 7), "plum1"); art.set(Math.round(fx - Math.cos(t) * 7), Math.round(fy - Math.sin(t) * 7), "plum1"); }
}
/** Paper-airplane keepsake: the viewer's own design and its simulated distance as a measured trail. */
export function drawFlight(folds: FoldParameters, distance: number, seed: string): Art {
  const art = new Art(W, H, "cream2");
  sky(art, seed); ruler(art); trail(art, distance, folds.wingAngle); blueprint(art, folds);
  art.vignette(0.3);
  return art;
}
