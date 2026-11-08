import { Art, box, ell, poly, R, seeded, type Ramp } from "./pixel";
import { boat, clockFace, hill, lantern, letter, littleTree, miniHouse, whale } from "./motifs";
import { cloud, moon } from "./sky";

const W = 106, H = 102;
const PAGE = { cx: 31, cy: 60 };
const lines = (art: Art, seed: string, x0: number, x1: number, top: number, count: number) => { const rng = seeded(seed); for (let i = 0; i < count; i++) { const y = top + i * 5, end = x1 - rng.int(0, 11); for (let x = x0; x < end;) { const word = rng.int(3, 8); art.line(x, y, Math.min(end, x + word), y, "tan1"); x += word + 2; } } };
const drop = (art: Art, x: number, y: number) => { art.set(x, y, "navy5"); art.set(x, y + 1, "navy2"); art.set(x, y + 2, "navy5"); };

/** Each library card's illustration, in the left page's ink. */
const VIGNETTES: Record<string, (art: Art) => void> = {
  "paper-boat": art => boat(art, PAGE.cx, PAGE.cy + 6),
  "forgotten-map": art => { art.obj(poly([[14, 48], [46, 46], [48, 74], [17, 76]]), R.cream, "v", 0.1); art.line(20, 70, 30, 62, "red1", 2); art.line(30, 62, 40, 66, "red1", 2); art.line(40, 66, 43, 54, "red1", 2); art.line(39, 50, 45, 56, "red0"); art.line(45, 50, 39, 56, "red0"); art.veil(box(33, 66, 15, 11), "cream2", 0.8); },
  "garden-tale": art => { art.fill(ell(18, 50, 5), "gold2"); art.veil(box(34, 48, 15, 28), "stone3", 0.4); art.line(14, 74, 48, 74, "wood1"); for (const [x, y] of [[23, 66], [40, 68]] as const) { art.line(x, 74, x, y, "leaf2"); art.obj(ell(x - 3, y, 3, 2), R.leaf, "ball", 0.15); art.obj(ell(x + 3, y + 1, 3, 2), R.leaf, "ball", 0.15); } },
  "little-almanac": art => { art.fill(ell(22, 50, 6), "gold2"); art.fill(ell(42, 50, 5), "stone3"); art.fill(ell(44, 49, 4), "cream1"); for (let y = 0; y < 3; y++) for (let x = 0; x < 6; x++) art.obj(box(15 + x * 6, 60 + y * 6, 4, 4), y === 1 && x === 3 ? R.red : R.cream, "v", 0.1, "wood1"); },
  "blue-bookmark": art => { art.obj(poly([[29, 32], [36, 32], [36, 82], [32.5, 78], [29, 82]]), R.navy, "h", 0.22); },
  "rainy-day-poem": art => { cloud(art, 31, 48, 28, ["stone1", "stone3", "cream2"]); for (const [x, y] of [[20, 58], [27, 62], [34, 58], [42, 62], [24, 70], [38, 70], [31, 72]] as const) drop(art, x, y); },
  "clockmaker-story": art => { clockFace(art, 31, 60, 16); for (const [x, y, s] of [[14, 76, 2], [48, 44, 2]] as const) art.obj(ell(x, y, s + 1.4), R.gold); },
  "traveler-journal": art => { art.obj(ell(31, 58, 15), R.cream, "ball", 0.2); art.line(31, 46, 31, 70, "wood1"); art.line(19, 58, 43, 58, "wood1"); art.obj(poly([[31, 48], [34, 58], [31, 68], [28, 58]]), R.red, "h", 0.1); for (let i = 0; i < 5; i++) art.fill(ell(15 + i * 7, 78, 1.1), "wood0"); },
  "whispering-atlas": art => { art.obj(ell(28, 60, 14), R.water, "ball", 0.2); art.obj(ell(23, 55, 6, 4), R.leaf); art.obj(ell(33, 66, 7, 3.6), R.leaf); for (const r of [18, 22]) for (let t = -0.6; t <= 0.6; t += 0.16) art.set(Math.round(28 + Math.cos(t) * r), Math.round(60 + Math.sin(t) * r), "plum2"); },
  "moonlit-fable": art => { art.fill(box(13, 46, 37, 34), "navy1"); moon(art, 38, 55, 7); art.fill(ell(42, 53, 6), "navy1"); art.fill(poly([[16, 80], [30, 68], [50, 80]]), "sage0"); art.fill(ell(26, 71, 3), "gold2"); art.fill(box(24, 69, 2, 2), "gold1"); },
  "golden-index": art => { art.obj(box(17, 44, 28, 36), R.gold, "ball", 0.15); art.obj(box(20, 47, 22, 30), R.paper, "v", 0.2, "gold0"); for (let i = 0; i < 6; i++) { art.line(23, 50 + i * 4, 37, 50 + i * 4, "wood1", 1); art.set(40, 50 + i * 4, "gold0"); } for (let i = 0; i < 3; i++) art.obj(box(44, 50 + i * 9, 4, 6), R.gold, "h"); },
  "endless-chapter": art => { for (let i = 0; i < 80; i++) { const t = i / 8, r = 2 + i * 0.25, x = 31 + Math.cos(t) * r, y = 60 + Math.sin(t) * r * 0.92; art.set(Math.round(x), Math.round(y), i % 4 === 3 ? "gold1" : "wood1"); } },
};
const COVERS: Record<string, Ramp> = { "moonlit-fable": R.navy, "golden-index": R.gold, "endless-chapter": R.plum, "whispering-atlas": R.teal, "traveler-journal": R.oak, "clockmaker-story": R.wood };
function room(art: Art, seed: string) {
  art.gradient(0, 0, W, H, ["wood0", "wood1", "wood2", "wood3"]);
  const rng = seeded(`${seed}:shelf`);
  for (const y of [11, 30]) { art.obj(box(-1, y, W + 2, 3), R.oak, "v", 0, "umber"); for (let x = 0; x < W;) { const bw = rng.int(3, 6), bh = rng.int(11, 17); const hue: Ramp = [R.teal, R.red, R.navy, R.gold, R.plum, R.leaf][rng.int(0, 5)]; art.obj(box(x, y - bh, bw, bh), hue, "h", 0.05, "umber"); x += bw + 1; } }
  art.obj(box(-1, 83, W + 2, 21), R.wood, "v", 0.1, "umber");
  for (let y = 86; y < H; y += 6) art.line(0, y, W, y, "wood0");
  art.glow(10, 12, 60, 0.75);
}
/** Library keepsake: an open book showing the found story's picture; words are unreadable marks. */
export function drawLibrary(cardId: string, seed: string): Art {
  const art = new Art(W, H, "wood1");
  room(art, seed);
  const cover = COVERS[cardId] ?? R.red;
  art.obj(poly([[6, 40], [53, 34], [100, 40], [102, 93], [53, 89], [4, 93]]), cover, "v", 0.1);
  art.obj(poly([[9, 41], [52, 36], [52, 86], [8, 90]]), R.paper, "h", 0.12);
  art.obj(poly([[54, 36], [97, 41], [98, 90], [54, 86]]), R.paper, "h", -0.05);
  art.line(53, 36, 53, 87, "tan1");
  lines(art, seed, 60, 92, 46, 8);
  (VIGNETTES[cardId] ?? (a => { a.spark(31, 60, "wood1", 5); }))(art);
  art.glow(26, 44, 34, 0.45);
  art.vignette(0.5);
  return art;
}

const STORIES: Record<string, (art: Art) => void> = {
  "the-little-door": art => { art.obj(box(-1, -1, W + 2, H + 2), ["plum0", "stone0", "stone1", "stone2", "stone3"], "v", -0.05); for (let y = 2; y < H; y += 8) art.line(0, y, W, y, "stone0", 3); for (let y = 2; y < H; y += 16) for (let x = (y % 32 ? 8 : 0); x < W; x += 16) art.line(x, y, x, y + 8, "stone0"); art.obj(poly([[43, 86], [43, 60], [53, 52], [63, 60], [63, 86]]), R.oak, "h", 0.15); art.fill(ell(59, 72, 1.4), "gold2"); art.line(40, 87, 66, 87, "umber"); art.glow(53, 72, 22, 1.2); art.obj(box(-1, 87, W + 2, 16), R.sage, "v", 0.1); },
  "a-paper-boat": art => { art.gradient(0, 0, W, 54, ["cream2", "gold3", "navy6", "navy5"]); art.gradient(0, 54, W, 48, ["navy2", "navy4", "teal1", "gold3"]); boat(art, 53, 58); art.glow(70, 22, 36, 0.9); },
  "the-lost-button": art => { art.gradient(0, 0, W, H, ["wood1", "wood2", "wood3", "wood4"]); for (let y = 16; y < H; y += 14) art.line(0, y, W, y, "wood0"); for (let y = 2; y < H; y += 28) for (let x = (y % 56 ? 14 : 34); x < W; x += 40) art.line(x, y, x, y + 14, "wood0"); art.obj(ell(53, 54, 17), R.red, "ball", 0.15); art.fill(ell(53, 54, 12), "red1"); art.outline(ell(53, 54, 12), "red0"); for (const [dx, dy] of [[-4, -4], [4, -4], [-4, 4], [4, 4]] as const) { art.fill(ell(53 + dx, 54 + dy, 2.2), "umber"); art.set(52 + dx, 53 + dy, "bark"); } art.line(49, 50, 57, 58, "cream1"); art.line(57, 50, 49, 58, "cream1"); art.glow(32, 26, 52, 0.55); },
  "a-quiet-visitor": art => { art.gradient(0, 0, W, H, ["navy1", "slate", "dusk", "plum1"]); art.obj(box(35, 20, 36, 66), R.oak, "h", 0.05); art.fill(box(40, 26, 26, 60), "gold2"); art.fill(box(44, 30, 18, 56), "cream2"); art.glow(53, 56, 40, 1.15); art.obj(box(-1, 86, W + 2, 16), R.wood, "v", 0.1); art.fill(ell(53, 76, 6, 8), "umber"); art.fill(ell(53, 64, 5), "umber"); art.fill(poly([[48, 62], [49, 56], [52, 61]]), "umber"); art.fill(poly([[58, 62], [57, 56], [54, 61]]), "umber"); art.fill(box(49, 84, 3, 3), "umber"); art.fill(box(54, 84, 3, 3), "umber"); },
  "the-small-tree": art => { art.gradient(0, 0, W, 84, ["cream2", "gold2", "wood5", "red2", "plum1", "dusk"]); hill(art, 80, R.sage); littleTree(art, 53, 80, 1); art.glow(76, 34, 34, 1); art.spark(78, 22, "cream2", 1); },
  "the-rain-letter": art => { art.gradient(0, 0, W, H, ["stone1", "plum0", "dusk", "slate"]); letter(art, 53, 52); const rng = seeded("rain-letter"); for (let i = 0; i < 110; i++) { const x = rng.int(0, W - 1), y = rng.int(0, H - 4); if (x > 37 && x < 69 && y > 42 && y < 62) continue; art.line(x, y, x - 1, y + 3, "navy5"); } art.glow(53, 52, 32, 0.8); },
  "lantern-keeper": art => { art.gradient(0, 0, W, H, ["dusk", "slate", "navy0", "navy0"]); hill(art, 82, R.sage); art.line(53, 40, 53, 84, "umber"); art.line(54, 40, 54, 84, "bark"); art.line(53, 40, 73, 40, "umber"); lantern(art, 72, 54, 1.25); art.fill(ell(42, 76, 5, 9), "umber"); art.fill(ell(42, 66, 4), "umber"); art.fill(poly([[36, 70], [42, 60], [48, 70]]), "umber"); },
  "the-silver-path": art => { art.gradient(0, 0, W, H, ["sage1", "dusk", "slate", "navy0"]); moon(art, 80, 16, 8.5); art.fill(poly([[0, 62], [22, 48], [52, 60], [84, 46], [106, 62], [106, 102], [0, 102]]), "sage0"); art.shade(poly([[0, 74], [34, 62], [70, 76], [106, 64], [106, 102], [0, 102]]), R.sage, "v", -0.25); const path: [number, number][] = [], other: [number, number][] = []; for (let i = 0; i <= 14; i++) { const t = i / 14, y = 44 + t * 58, mid = 53 + Math.sin(t * 4.5) * 12 * (1 - t * 0.2), half = 1 + t * 13; path.push([mid - half, y]); other.unshift([mid + half, y]); } art.shade(poly([...path, ...other]), R.silver, "v", 0.1); art.glow(80, 30, 40, 0.45); },
  "a-house-of-clouds": art => { art.gradient(0, 0, W, H, ["cream2", "navy6", "navy5", "navy4"]); cloud(art, 53, 72, 90, ["stone3", "navy6", "cream2", "white"]); cloud(art, 22, 58, 46, ["navy6", "cream2", "white"]); cloud(art, 84, 60, 50, ["navy6", "cream2", "white"]); miniHouse(art, 53, 62); art.glow(84, 18, 36, 1); },
  "moon-garden": art => { art.gradient(0, 0, W, 60, ["plum1", "dusk", "slate", "navy0"]); moon(art, 28, 18, 10); art.shade(box(0, 60, W, 42), R.sage, "v", -0.1); for (let row = 0; row < 3; row++) for (let x = 6 + row * 4; x < W; x += 12) { const y = 66 + row * 12; art.line(x, y + 8, x, y, "sage2"); art.fill(ell(x, y, 3), row === 1 ? "cream2" : "plum2"); art.set(x, y, "gold2"); } art.glow(28, 48, 40, 0.5); },
  "the-last-star": art => { art.gradient(0, 0, W, H, ["plum0", "dusk", "slate", "navy0", "navy0"]); hill(art, 82, ["sage0", "sage0", "sage1"]); art.glow(53, 34, 26, 1.3); art.spark(53, 34, "white", 5); art.fill(ell(53, 34, 2.4), "white"); },
  "a-whale-in-the-sky": art => { art.gradient(0, 0, W, H, ["gold3", "cream1", "navy6", "navy5", "navy4"]); cloud(art, 22, 16, 36, ["navy6", "cream2", "white"]); cloud(art, 84, 84, 44, ["navy6", "cream2", "white"]); whale(art, 49, 48); art.glow(26, 24, 36, 0.5); },
};
/** Short-story keepsake: one illustrated plate for the story that was read. */
export function drawStory(cardId: string): Art {
  const art = new Art(W, H, "cream2");
  (STORIES[cardId] ?? ((a: Art) => { a.gradient(0, 0, W, H, ["cream0", "cream1", "cream2"]); a.obj(box(36, 28, 34, 46), R.red, "v", 0.1); a.spark(53, 50, "cream2", 5); }))(art);
  art.vignette(0.45);
  return art;
}
