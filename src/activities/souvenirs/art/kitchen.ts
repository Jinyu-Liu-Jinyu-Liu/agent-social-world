import { Art, box, ell, minus, or, poly, R, seeded, type Ramp } from "./pixel";

const W = 106, H = 102, CX = 53, CY = 58;
const steam = (art: Art, x: number, y: number, count = 3) => { for (let c = 0; c < count; c++) for (let i = 0; i < 12; i++) { const yy = y - i * 1.6, xx = x + (c - (count - 1) / 2) * 9 + Math.sin(i / 2 + c) * 2; if (i % 4 !== 3) art.set(Math.round(xx), Math.round(yy), "cream2"); } };
const plate = (art: Art) => { art.obj(ell(CX, CY + 8, 37, 13), R.cream, "ball", 0.25); art.fill(ell(CX, CY + 7, 28, 9), "cream0"); art.outline(ell(CX, CY + 7, 28, 9), "terra3"); };
const bowl = (art: Art, ramp: Ramp = R.teal) => { art.obj(minus(ell(CX, CY + 2, 26, 20), box(CX - 30, CY - 22, 60, 19)), ramp, "ball", 0.1); art.fill(ell(CX, CY - 2, 26, 7), "umber"); };
const dumpling = (art: Art, x: number, y: number) => { art.obj(or(ell(x, y + 1, 8, 5.4), poly([[x - 8, y], [x, y - 7], [x + 8, y]])), R.paper, "ball", 0.15); for (let i = -5; i <= 5; i += 2) art.set(x + i, y - 2 + Math.abs(i) * 0.3, "cream0"); };
const herb = (art: Art, x: number, y: number) => { art.fill(ell(x, y, 2.4, 1.4), "leaf3"); art.set(x - 1, y, "leaf1"); art.set(x + 1, y - 1, "leaf5"); };
const noodles = (art: Art, c: Ramp) => { for (let i = 0; i < 9; i++) for (let t = 0; t < 40; t++) { const x = CX - 22 + t * 1.1, y = CY - 5 + i * 1.3 + Math.sin(t / 3 + i) * 1.6; if (ell(CX, CY - 2, 24, 6.4).has(Math.round(x), Math.round(y))) art.set(Math.round(x), Math.round(y), c[(i + t) % c.length]); } };

/** One dish per kitchen card, sitting on the checked cloth. */
const DISHES: Record<string, (art: Art) => void> = {
  "moonberry-pie": art => { plate(art); art.obj(ell(CX, CY + 2, 27, 11), R.oak, "ball", 0.1); art.fill(ell(CX, CY, 23, 9), "plum1"); for (let i = -2; i <= 2; i++) { art.line(CX + i * 9 - 8, CY - 8, CX + i * 9 + 8, CY + 8, "gold2"); art.line(CX + i * 9 + 8, CY - 8, CX + i * 9 - 8, CY + 8, "gold2"); } for (const [x, y] of [[46, 54], [60, 60], [53, 62]] as const) art.fill(ell(x, y, 2), "plum2"); },
  "honey-toast": art => { plate(art); art.obj(round4(CX - 18, CY - 15, 36, 26), R.oak, "v", 0.1); art.fill(box(CX - 12, CY - 9, 24, 15), "gold2"); art.fill(box(CX - 8, CY - 6, 10, 9), "cream2"); for (const x of [CX - 15, CX - 6, CX + 12]) art.rect(x, CY + 3, 3, 5, "gold1"); art.obj(box(CX + 8, CY - 4, 12, 7), R.paper, "v", 0.2); },
  "rainy-day-soup": art => { bowl(art, R.teal); art.fill(ell(CX, CY - 2, 23, 6), "gold1"); art.fill(ell(CX - 4, CY - 4, 12, 3), "gold2"); art.fill(ell(CX + 8, CY, 3, 1.4), "wood2"); herb(art, CX - 9, CY - 2); herb(art, CX + 2, CY - 4); steam(art, CX, CY - 9); },
  "herb-dumplings": art => { plate(art); dumpling(art, CX - 12, CY + 4); dumpling(art, CX + 12, CY + 4); dumpling(art, CX, CY - 6); herb(art, CX - 2, CY + 9); herb(art, CX + 20, CY - 4); herb(art, CX - 22, CY - 4); steam(art, CX, CY - 14, 2); },
  "golden-noodles": art => { bowl(art, R.red); noodles(art, ["gold1", "gold2", "cream2"]); art.line(CX + 12, CY - 22, CX + 2, CY - 2, "wood1"); art.line(CX + 17, CY - 22, CX + 7, CY - 2, "wood2"); steam(art, CX - 8, CY - 9, 2); },
  "garden-omelet": art => { plate(art); art.obj(or(ell(CX, CY + 3, 26, 11)), R.gold, "ball", 0.25); art.line(CX - 22, CY + 2, CX + 22, CY + 5, "gold0"); for (const [x, y] of [[-13, 0], [-3, -3], [8, 0], [16, 5], [-9, 7]] as const) herb(art, CX + x, CY + y); art.fill(ell(CX + 8, CY + 5, 2, 1.6), "red2"); },
  "lantern-stew": art => { bowl(art, R.oak); art.fill(ell(CX, CY - 2, 23, 6), "wood1"); for (const [x, y] of [[-10, -2], [2, -3], [11, -1], [-3, 1]] as const) art.fill(ell(CX + x, CY + y, 3, 2), "gold1"); art.obj(ell(CX + 16, CY - 15, 5, 6), R.gold, "ball", 0.2); art.line(CX + 16, CY - 22, CX + 16, CY - 20, "umber"); art.glow(CX + 16, CY - 14, 16, 1.2); steam(art, CX - 8, CY - 9, 2); },
  "silver-pear-tart": art => { plate(art); art.obj(ell(CX, CY + 2, 26, 11), R.oak, "ball", 0.1); art.fill(ell(CX, CY + 1, 22, 8.6), "cream1"); for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, x = CX + Math.cos(a) * 14, y = CY + 1 + Math.sin(a) * 5; art.obj(ell(x, y, 5, 2.6), R.silver, "ball", 0.2, "stone1"); } art.fill(ell(CX, CY + 1, 4, 2), "gold2"); },
  "cloud-rice": art => { bowl(art, R.navy); art.obj(or(ell(CX, CY - 8, 21, 13), ell(CX - 15, CY - 3, 9), ell(CX + 15, CY - 3, 9), ell(CX + 5, CY - 16, 9)), R.paper, "ball", 0.3); const rng = seeded("rice"); for (let i = 0; i < 18; i++) art.set(rng.int(CX - 18, CX + 18), rng.int(CY - 18, CY - 2), "cream1"); },
  "starflower-cake": art => { plate(art); art.obj(box(CX - 18, CY - 8, 36, 20), R.paper, "v", 0.15); art.rect(CX - 17, CY + 1, 34, 2, "red2"); art.obj(box(CX - 14, CY - 21, 28, 13), R.paper, "v", 0.2); art.rect(CX - 13, CY - 15, 26, 2, "gold2"); for (const [x, y] of [[-8, -24], [0, -26], [8, -24], [-14, -11], [14, -11]] as const) { art.spark(CX + x, CY + y, "gold1", 2); art.set(CX + x, CY + y, "red1"); } art.glow(CX - 10, CY - 22, 24, 0.5); },
  "sunset-curry": art => { plate(art); art.obj(ell(CX - 12, CY - 1, 15, 9), R.paper, "ball", 0.25); art.shade(ell(CX + 8, CY + 4, 20, 10), ["red1", "gold0", "gold1", "gold2"], "h", 0.05); for (const [x, y] of [[8, 3], [16, 6], [2, 8]] as const) art.fill(ell(CX + x, CY + y, 2.4, 1.6), "wood5"); herb(art, CX - 12, CY - 7); },
  "comet-pudding": art => { plate(art); art.obj(poly([[CX - 15, CY + 10], [CX - 11, CY - 12], [CX + 11, CY - 12], [CX + 15, CY + 10]]), R.gold, "h", 0.1); art.obj(ell(CX, CY - 12, 12, 4), R.copper, "ball", 0.2); for (let i = 0; i < 26; i++) { const x = CX + 4 + i, y = CY - 16 - i * 0.7; art.set(Math.round(x), Math.round(y), i < 12 ? "white" : "gold2"); if (i % 3 === 0) art.set(Math.round(x + 1), Math.round(y) + 1, "gold1"); } art.spark(CX + 2, CY - 15, "white", 2); art.glow(CX + 8, CY - 18, 18, 1); },
};
function round4(x: number, y: number, w: number, h: number) { return or(box(x + 2, y, w - 4, h), box(x, y + 2, w, h - 4), box(x + 1, y + 1, w - 2, h - 2)); }
function kitchen(art: Art, seed: string) {
  art.gradient(0, 0, W, 72, ["cream0", "cream1", "cream2"]);
  for (let y = 5; y < 70; y += 9) art.line(0, y, W, y, "cream0"); for (let y = 5, r = 0; y < 70; y += 9, r++) for (let x = (r % 2) * 9; x < W; x += 18) art.line(x, y, x, y + 9, "cream0");
  const win = box(12, 8, 30, 28);
  art.obj(win, R.oak, "v", 0.1); art.gradient(14, 10, 26, 24, ["cream2", "navy6", "navy5"]); art.line(27, 10, 27, 33, "wood1"); art.line(14, 22, 39, 22, "wood1"); art.obj(box(9, 36, 36, 3), R.oak, "v");
  art.glow(26, 30, 44, 1.05);
  const rng = seeded(`${seed}:table`);
  art.obj(box(-1, 72, W + 2, 31), R.oak, "v", 0.1);
  for (let y = 72; y < H; y++) for (let x = 0; x < W; x++) { const hit = (Math.floor(x / 9) + Math.floor(y / 9)) % 2 === 0; if (hit) art.set(x, y, (x + y) % 2 ? "red2" : "cream1"); else if ((x * 3 + y) % 7 === 0) art.set(x, y, "cream2"); else art.set(x, y, "white"); }
  art.line(0, 72, W, 72, "out");
  art.fill(ell(84, rng.int(66, 69), 5, 3), "terra3");
  art.obj(box(80, 60, 8, 10), R.terra, "v", 0.15); art.obj(ell(84, 56, 6), R.leaf); art.obj(ell(79, 59, 4), R.sage); art.obj(ell(89, 59, 4), R.leaf);
  art.dim(53, 88, 40, 0.45);
}
const fallbackDish: (art: Art) => void = art => { plate(art); art.obj(ell(CX, CY + 2, 18, 8), R.gold, "ball", 0.2); steam(art, CX, CY - 7, 2); };
/** Kitchen keepsake: the dish the recorded recipe card names. */
export function drawKitchen(cardId: string, seed: string): Art {
  const art = new Art(W, H, "cream1");
  kitchen(art, seed);
  (DISHES[cardId] ?? fallbackDish)(art);
  art.vignette(0.4);
  return art;
}
