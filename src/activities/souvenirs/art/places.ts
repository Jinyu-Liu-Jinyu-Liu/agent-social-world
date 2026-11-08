import { Art, box, ell, minus, or, poly, R, round, seeded, type Colour, type Ramp } from "./pixel";
import { bell, clockFace, hill, umbrella } from "./motifs";
import { cloud } from "./sky";

const W = 106, H = 102;
const pine = (art: Art, x: number, y: number, s: number, ramp: Ramp = R.sage) => { art.obj(box(x - 1, y - 4, 3, 5), R.wood); for (let i = 0; i < 3; i++) art.obj(poly([[x - 10 * s + i * 2, y - 4 - i * 8 * s], [x, y - 16 * s - i * 8 * s], [x + 10 * s - i * 2, y - 4 - i * 8 * s]]), ramp, "h", 0.1); };

const SCREENS: Record<string, (art: Art) => void> = {
  "cinema-1": art => { art.gradient(20, 12, 66, 42, ["gold1", "red2", "plum1", "dusk"]); art.fill(ell(53, 54, 14, 6), "gold2"); art.fill(box(18, 54, 70, 2), "plum1"); art.obj(ell(53, 33, 12), ["umber", "bark", "stone1"], "ball", 0.25); for (let a = 0; a < 6; a++) art.fill(ell(53 + Math.cos(a) * 7, 33 + Math.sin(a) * 7, 2.2), "ink"); art.fill(ell(53, 33, 1.6), "ink"); },
  "cinema-2": art => { art.gradient(20, 12, 66, 42, ["plum1", "dusk", "navy1", "navy0"]); art.obj(minus(ell(53, 33, 16), ell(61, 29, 13)), R.paper, "ball", 0.25, "tan1"); art.line(44, 12, 44, 25, "cream2"); art.line(50, 12, 50, 19, "cream2"); for (const [x, y] of [[30, 20], [72, 18], [78, 42], [24, 44]] as const) art.spark(x, y, "gold2", 1); },
  "cinema-3": art => { art.gradient(20, 12, 66, 42, ["gold2", "cream1", "cream2"]); art.obj(round(41, 22, 24, 22, 4), R.red, "v", 0.1); art.obj(box(38, 40, 30, 8), R.red, "v", 0.1); art.fill(box(44, 28, 18, 2), "red0"); art.glow(53, 34, 26, 0.9); art.rect(40, 48, 3, 5, "umber"); art.rect(63, 48, 3, 5, "umber"); },
  "cinema-4": art => { art.rect(20, 12, 66, 42, "ink"); const rng = seeded("credits"); for (let i = 0; i < 7; i++) { const y = 15 + i * 6, half = rng.int(10, 24); art.line(53 - half, y, 53 + half, y, i % 3 === 0 ? "gold2" : "cream0", 1); } },
};
function cinema(art: Art, cardId: string) {
  art.gradient(0, 0, W, H, ["ink", "umber", "dusk", "plum0"]);
  art.obj(box(16, 8, 74, 50), ["umber", "bark"], "v", 0, "ink");
  (SCREENS[cardId] ?? (a => a.gradient(20, 12, 66, 42, ["cream0", "cream1", "cream2"])))(art);
  for (const s of [-1, 1]) { const x = s < 0 ? 4 : 92; art.obj(box(x, 2, 10, 62), R.red, "h", 0.1); for (let i = 2; i < 62; i += 8) art.line(x + 4, i, x + 4, i + 3, "red0"); }
  for (const [top, base] of [[70, 0], [82, 8]] as const) for (let x = base - 14; x < W + 8; x += 18) { art.obj(round(x, top, 15, 24, 4), R.red, "v", 0.05, "ink"); art.fill(box(x + 2, top + 3, 11, 5), "red0"); }
  art.dim(53, 90, 60, 0.7);
  art.glow(53, 34, 40, 0.42);
  art.fill(box(49, 0, 8, 3), "stone1"); art.set(52, 3, "gold2"); art.set(53, 3, "white"); art.set(52, 4, "gold1"); art.set(53, 4, "gold1");
}
const STAGES: Record<string, (art: Art) => void> = {
  "story-corner-1": art => { art.line(53, 14, 53, 32, "umber"); bell(art, 53, 44, 1.4); art.line(42, 58, 64, 58, "gold1"); },
  "story-corner-2": art => { umbrella(art, 53, 40, R.teal); for (const [x, y] of [[18, 22], [32, 36], [78, 32], [90, 20], [22, 50], [86, 50]] as const) art.line(x, y, x - 1, y + 3, "navy5"); },
  "story-corner-3": art => { art.obj(poly([[30, 24], [74, 22], [76, 60], [28, 62]]), R.cream, "v", 0.1); art.line(36, 54, 48, 42, "red1", 2); art.line(48, 42, 60, 46, "red1", 2); art.line(60, 46, 66, 32, "red1", 2); art.obj(poly([[63, 32], [69, 32], [66, 26]]), R.red); art.spark(36, 54, "umber", 1); },
  "story-corner-4": art => { art.obj(box(39, 30, 28, 34), R.oak, "v", 0.1); art.obj(box(42, 36, 22, 22), R.navy, "h", 0.2, "navy0"); for (let y = 38; y < 57; y += 3) art.line(43, y, 62, y, "navy5"); for (let i = 0; i < 60; i++) { const x = 18 + i * 0.5, y = 60 - Math.sin(i / 5) * 8 + i * 0.1; art.rect(Math.round(x), Math.round(y), 2, 2, "navy2"); } },
};
function storyCorner(art: Art, cardId: string) {
  art.gradient(0, 0, W, H, ["bark", "wood0", "wood1", "wood2"]);
  art.obj(box(5, 4, 96, 80), R.oak, "v", 0.1);
  art.gradient(11, 13, 84, 62, ["navy5", "navy4", "plum2", "plum1"]);
  (STAGES[cardId] ?? (a => a.spark(53, 42, "gold2", 5)))(art);
  art.obj(box(11, 9, 84, 8), R.red, "v", 0.1); for (let x = 11; x < 95; x += 7) { art.fill(ell(x + 3.5, 17, 3.5, 3), "red1"); art.outline(ell(x + 3.5, 17, 3.5, 3), "red0"); }
  for (const [x, flip] of [[11, 1], [95, -1]] as const) art.obj(poly([[x, 17], [x + 13 * flip, 17], [x + 3 * flip, 76], [x, 76]]), R.red, "h", 0.1);
  art.obj(box(9, 74, 88, 8), R.gold, "v", 0.25);
  art.rect(0, 84, W, 18, "umber"); art.gradient(0, 86, W, 16, ["wood0", "wood1"]);
  art.glow(53, 44, 36, 0.8);
}
const TRAILS: Record<string, (art: Art) => void> = {
  "mountain-trail-1": art => { const rock = or(ell(52, 82, 28, 14), ell(40, 73, 15)); art.obj(rock, R.stone, "ball", 0.05); art.haze(44, 69, 24, 12, "leaf2", 1.5); art.haze(44, 68, 15, 7, "leaf3", 1.1); const rng = seeded("moss"); for (let i = 0; i < 70; i++) { const x = rng.int(24, 74), y = rng.int(60, 88); if (rock.has(x, y) && ((x - 44) / 26) ** 2 + ((y - 69) / 13) ** 2 < 1) art.set(x, y, i % 3 ? "leaf3" : "leaf5"); } },
  "mountain-trail-2": art => { const rng = seeded("grass"); for (let i = 0; i < 90; i++) { const x = rng.int(0, W - 1), base = rng.int(62, 100), h = rng.int(5, 12); for (let n = 0; n < h; n++) art.set(x + Math.round((n * n) / 18), base - n, i % 3 ? "leaf3" : "leaf5"); art.set(x, base, "leaf1"); } },
  "mountain-trail-3": art => { art.line(14, 84, 84, 70, "umber"); art.obj(poly([[14, 83], [86, 68], [90, 73], [18, 88]]), R.wood, "v", 0.1); art.line(50, 77, 64, 62, "umber"); art.line(51, 77, 65, 62, "bark"); art.obj(ell(66, 59, 4, 3), R.leaf, "ball", 0.1); art.obj(ell(72, 64, 3, 2), R.leaf, "ball", 0.1); },
  "mountain-trail-4": art => { art.chill(46, 54, 34, 1.5); art.chill(46, 54, 18, 0.8); cloud(art, 56, 12, 62, ["stone3", "navy6", "cream2", "white"]); },
};
function mountain(art: Art, cardId: string, seed: string) {
  art.gradient(0, 0, W, 62, ["cream2", "navy6", "navy5", "navy4"]);
  cloud(art, 22, 12, 30, ["navy6", "cream2", "white"]);
  art.obj(poly([[-4, 62], [26, 22], [50, 58], [78, 14], [112, 62]]), R.stone, "h", 0.05, "stone0");
  art.fill(poly([[17, 34], [26, 22], [36, 36], [29, 33], [24, 38]]), "white"); art.fill(poly([[69, 28], [78, 14], [89, 30], [80, 26], [74, 31]]), "white");
  hill(art, 58, R.sage); pine(art, 10, 70, 1.2); pine(art, 28, 66, 0.8); pine(art, 96, 72, 1.3);
  const rng = seeded(`${seed}:path`);
  art.shade(poly([[42, 102], [50, 74], [56, 66], [62, 66], [60, 76], [72, 102]]), R.cream, "v", 0.05);
  for (let i = 0; i < 12; i++) { art.set(rng.int(46, 66), rng.int(70, 100), "terra3"); }
  (TRAILS[cardId] ?? (a => a.fill(ell(53, 84, 8, 4), "stone3")))(art);
  art.glow(82, 18, 44, 0.75);
}
const EXHIBITS: Record<string, (art: Art) => void> = {
  "museum-1": art => { art.obj(poly([[47, 54], [59, 54], [62, 28], [44, 28]]), R.paper, "v", 0.1); art.rect(45, 37, 16, 4, "red1"); art.rect(46, 46, 14, 4, "red1"); art.obj(box(43, 18, 20, 10), R.gold, "h", 0.1); art.fill(box(46, 21, 14, 5), "cream2"); art.obj(poly([[42, 18], [53, 8], [64, 18]]), R.red, "h", 0.1); art.veil(poly([[46, 22], [8, 12], [8, 34]]), "cream1", 0.5); art.veil(poly([[60, 22], [98, 12], [98, 34]]), "cream1", 0.5); art.glow(53, 23, 18, 1.2); },
  "museum-2": art => { art.obj(box(30, 22, 46, 33), R.gold, "h", 0.1); art.gradient(34, 26, 38, 25, ["navy2", "navy4", "teal1"]); for (let row = 0; row < 3; row++) for (let t = 0; t < 36; t++) art.set(35 + t, Math.round(32 + row * 7 + Math.sin(t / 3 + row) * 2), row === 1 ? "white" : "navy6"); },
  "museum-3": art => { clockFace(art, 53, 36, 18, -1.5, -1.62); art.obj(box(49, 53, 8, 4), R.wood, "h"); art.spark(62, 18, "gold2", 1); },
  "museum-4": art => { for (let i = 0; i < 5; i++) art.obj(box(40 + i * 6, 49 - i * 6, 7, 6 + i * 6), R.stone, "v", 0.2); for (const [x, y] of [[45, 28], [52, 20], [59, 14], [66, 26], [38, 38], [74, 36]] as const) { art.line(x, y, x - 1, y + 3, "navy5"); art.set(x - 2, y + 4, "navy2"); } },
};
function museum(art: Art, cardId: string) {
  art.gradient(0, 0, W, 70, ["cream0", "cream1", "cream2"]);
  art.rect(0, 66, W, 4, "wood1"); art.line(0, 66, W, 66, "out");
  art.obj(box(10, 12, 15, 19), R.gold, "h", 0.1); art.fill(box(12, 14, 11, 15), "sage3");
  art.obj(box(81, 16, 15, 15), R.gold, "h", 0.1); art.fill(box(83, 18, 11, 11), "plum1");
  for (let y = 70; y < H; y += 5) for (let x = 0; x < W; x += 5) art.rect(x, y, 5, 5, (x + y) % 10 === 0 ? "cream0" : "wood2");
  art.veil(poly([[53, 0], [84, 74], [22, 74]]), "cream2", 0.3);
  (EXHIBITS[cardId] ?? (a => a.spark(53, 36, "gold2", 5)))(art);
  art.veil(box(26, 6, 54, 52), "navy6", 0.1); art.outline(box(26, 6, 54, 52), "wood1"); art.line(30, 10, 44, 32, "white", 2);
  art.obj(box(30, 62, 46, 38), R.oak, "v", 0.05); art.obj(box(26, 58, 54, 6), R.cream, "v", 0.2);
  art.glow(53, 24, 36, 0.9);
}
function bathSoap(art: Art, seed: string) {
  const rng = seeded(`${seed}:bubbles`);
  for (let i = 0; i < 28; i++) { const x = rng.int(18, 88), y = rng.int(33, 58), r = rng.int(2, 5); art.fill(ell(x, y, r), i % 3 ? "white" : "cream2"); art.outline(ell(x, y, r), "navy6"); art.set(x - 1, y - 1, "white"); }
  for (let i = 0; i < 8; i++) { const x = rng.int(12, 90), y = rng.int(6, 28), r = rng.int(1, 3); art.outline(ell(x, y, r), "navy6"); art.set(x - 1, y - 1, "white"); }
}
function bath(art: Art, seed: string) {
  art.gradient(0, 0, W, 70, ["cream0", "cream1", "cream2"]);
  for (let y = 0; y < 40; y += 6) for (let x = (y % 12) * 2; x < W; x += 12) art.rect(x, y, 11, 5, "cream2");
  for (let y = 0; y < 40; y += 6) art.line(0, y + 5, W, y + 5, "cream0");
  art.rect(0, 40, W, 3, "teal0");
  art.obj(round(10, 6, 24, 28, 3), R.oak, "v", 0.1); art.gradient(13, 9, 18, 22, ["cream2", "navy6", "navy5"]); art.line(22, 9, 22, 31, "wood1");
  art.glow(22, 24, 46, 1.2);
  art.gradient(0, 70, W, 32, ["wood1", "wood2", "wood3"]); for (let y = 76; y < H; y += 8) art.line(0, y, W, y, "wood0");
  const tub = or(round(12, 46, 82, 38, 16), box(12, 46, 82, 16));
  art.fill(ell(16, 86, 5), "gold0"); art.fill(ell(90, 86, 5), "gold0");
  art.obj(tub, R.teal, "v", 0.1);
  art.rect(9, 44, 88, 5, "cream2"); art.outline(box(9, 44, 88, 5)); art.line(9, 48, 96, 48, "cream0");
  bathSoap(art, seed);
  const rng = seeded(`${seed}:duck`), body: Colour = rng.next() < 0.5 ? "gold2" : "cream2";
  const dx = rng.int(30, 60);
  art.obj(ell(dx, 40, 7, 5), [body === "gold2" ? "gold0" : "terra3", body, "cream2"], "ball", 0.15); art.obj(ell(dx - 5, 33, 4.2), [body === "gold2" ? "gold0" : "terra3", body, "cream2"], "ball", 0.15); art.fill(box(dx - 11, 33, 3, 2), "red2"); art.set(dx - 6, 32, "umber");
  for (let c = 0; c < 3; c++) for (let i = 0; i < 18; i++) if (i % 3 !== 2) art.set(Math.round(40 + c * 16 + Math.sin(i / 3 + c * 2) * 2), 42 - i, "cream2");
  art.glow(52, 44, 30, 0.45);
}
export function drawPlace(activity: "cinema" | "story-corner" | "mountain-trail" | "museum", cardId: string, seed: string): Art {
  const art = new Art(W, H, "cream2");
  if (activity === "cinema") cinema(art, cardId); else if (activity === "story-corner") storyCorner(art, cardId); else if (activity === "mountain-trail") mountain(art, cardId, seed); else museum(art, cardId);
  art.vignette(0.45);
  return art;
}
/** Bath keepsake: the record holds only a seed, so nothing but decoration varies. */
export function drawBath(seed: string): Art { const art = new Art(W, H, "cream2"); bath(art, seed); art.vignette(0.45); return art; }
