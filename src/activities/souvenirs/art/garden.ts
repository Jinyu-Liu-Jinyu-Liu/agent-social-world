import { Art, box, ell, or, poly, R, seeded, type Colour, type Ramp } from "./pixel";

const W = 106, H = 102, CX = 53, SOIL = 70;
export type Growth = "seed" | "sprout" | "unknown";
type Seed = { rx: number; ry: number; ramp: Ramp; mark?: Colour };
/** What each plant's seed looks like. A seed stays a seed, whatever the card rarity. */
const SEEDS: Record<string, Seed> = {
  "daisy-seed": { rx: 3.2, ry: 2, ramp: ["wood0", "wood2", "gold1"] },
  "mint-sprout": { rx: 2.4, ry: 1.8, ramp: ["sage1", "sage2", "leaf4"] },
  "clover-seed": { rx: 2.8, ry: 2.4, ramp: ["leaf1", "leaf3", "leaf6"] },
  "sunflower-seed": { rx: 5, ry: 2.8, ramp: ["umber", "stone1", "cream1"], mark: "cream2" },
  "thyme-sprout": { rx: 2.2, ry: 1.6, ramp: ["sage1", "sage2", "leaf4"] },
  "poppy-seed": { rx: 2, ry: 1.6, ramp: ["navy3", "stone1", "stone3"] },
  "lantern-bloom": { rx: 4, ry: 3.2, ramp: ["gold0", "gold1", "gold2", "cream2"] },
  "silver-fern": { rx: 2.8, ry: 2, ramp: ["stone1", "stone3", "navy6"] },
  "rain-lily": { rx: 3.2, ry: 2.4, ramp: ["navy2", "navy5", "navy6"] },
  moonflower: { rx: 4.4, ry: 3, ramp: ["plum1", "plum2", "cream2"] },
  "star-blossom": { rx: 3.8, ry: 3.2, ramp: ["gold0", "gold2", "white"], mark: "white" },
  "ancient-oak": { rx: 5.4, ry: 4, ramp: ["wood0", "wood2", "gold1"] },
};
const stem = (art: Art, top: number, lean = 0) => { for (let y = SOIL; y >= top; y--) { const x = CX + Math.round(((SOIL - y) / (SOIL - top)) * lean); art.set(x, y, "leaf2"); art.set(x + 1, y, "leaf1"); } };
const leaf = (art: Art, x: number, y: number, rx: number, ry: number, ramp: Ramp = R.leaf) => art.obj(ell(x, y, rx, ry), ramp, "ball", 0.12);
/** Species-specific first growth. Only ever a small sprout, never a grown plant. */
const SPROUTS: Record<string, (art: Art) => void> = {
  "daisy-seed": art => { stem(art, 56); leaf(art, CX - 6, 55, 6, 3.6); leaf(art, CX + 7, 56, 5.6, 3.2); },
  "mint-sprout": art => { stem(art, 44); for (const [dy, r] of [[58, 7], [46, 5.5]] as const) { leaf(art, CX - r - 1, dy, r, r * 0.68, R.sage); leaf(art, CX + r + 2, dy, r, r * 0.68, R.sage); } leaf(art, CX + 1, 40, 3.5, 3, R.sage); },
  "clover-seed": art => { stem(art, 52); for (const [dx, dy] of [[-5, 49], [6, 49], [0, 41]] as const) { const x = CX + dx; art.obj(or(ell(x - 2.2, dy - 1, 3), ell(x + 2.2, dy - 1, 3), ell(x, dy + 1.5, 2.8)), R.leaf, "ball", 0.1); } },
  "sunflower-seed": art => { for (let y = SOIL; y >= 46; y--) { art.set(CX, y, "leaf3"); art.set(CX + 1, y, "leaf2"); art.set(CX - 1, y, "leaf2"); } leaf(art, CX - 10, 47, 11, 6); leaf(art, CX + 11, 48, 10.5, 5.6); art.fill(ell(CX - 13, 45, 4, 1.5), "leaf6"); },
  "thyme-sprout": art => { stem(art, 42, -3); stem(art, 48, 7); for (let i = 0; i < 9; i++) { const y = 66 - i * 3, d = i % 2 ? 5 : -5; leaf(art, CX + d + (i > 5 ? 2 : 0), y, 2.4, 1.6, R.sage); } },
  "poppy-seed": art => { stem(art, 50); for (const d of [-1, 1]) for (let i = 0; i < 5; i++) art.line(CX, 66 - i * 3, CX + d * (6 + i), 62 - i * 4, i % 2 ? "leaf3" : "leaf2"); },
  "lantern-bloom": art => { stem(art, 45); leaf(art, CX - 7, 57, 6.4, 3.6); leaf(art, CX + 8, 59, 6, 3.4); art.obj(ell(CX, 41, 3, 4.2), ["leaf2", "gold0", "gold2"], "ball"); art.glow(CX, 41, 9, 1.1); },
  "silver-fern": art => { for (let y = SOIL; y >= 44; y--) { art.set(CX, y, "leaf2"); art.set(CX + 1, y, "stone3"); } for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2.4, r = 9 - i * 0.26, x = CX + Math.round(Math.cos(a) * r) - 1, y = 37 + Math.round(Math.sin(a) * r); art.rect(x, y, 2, 2, i % 3 ? "stone3" : "navy6"); } art.outline(ell(CX - 1, 37, 11, 9), "stone1"); for (let i = 0; i < 4; i++) { art.obj(ell(CX - 4 - i, 62 - i * 6, 3.6, 1.8), R.silver, "ball", 0.1, "stone1"); art.obj(ell(CX + 5 + i, 60 - i * 6, 3.6, 1.8), R.silver, "ball", 0.1, "stone1"); } },
  "rain-lily": art => { for (const [l, t] of [[-8, 42], [-2, 36], [6, 40]] as const) { for (let y = SOIL; y >= t; y--) { const x = CX + Math.round(((SOIL - y) / (SOIL - t)) * l); art.set(x, y, "leaf3"); art.set(x + 1, y, "leaf1"); } } art.obj(ell(CX + 6, 42, 2.4, 3), R.water, "ball", 0.2); },
  moonflower: art => { stem(art, 48); art.obj(poly([[CX - 16, 47], [CX - 3, 40], [CX - 1, 52]]), ["sage1", "leaf3", "leaf4", "cream1"], "ball"); art.obj(poly([[CX + 15, 49], [CX + 3, 41], [CX + 1, 53]]), ["sage1", "leaf3", "leaf4", "cream1"], "ball"); art.glow(CX + 3, 42, 16, 0.7); },
  "star-blossom": art => { stem(art, 49); for (const [dx, dy] of [[-10, 45], [10, 45], [0, 34], [-7, 56], [7, 56]] as const) art.obj(poly([[CX, 46], [CX + dx - dy * 0.12, 46 + (dy - 46) - 2], [CX + dx + 3, dy + 4]]), R.leaf, "v", 0.1); art.spark(CX, 45, "gold2", 2); },
  "ancient-oak": art => { for (let y = SOIL; y >= 40; y--) { art.set(CX, y, "wood1"); art.set(CX + 1, y, "wood0"); } for (const [x, y, flip] of [[CX - 10, 49, -1], [CX + 11, 50, 1], [CX, 38, 0]] as const) { art.obj(or(ell(x, y, 7, 4.2), ell(x - 4, y + 2, 3.4), ell(x + 4, y + 2, 3.4), ell(x + flip * 3, y - 3, 3.4)), R.leaf, "ball", 0.05); art.line(x - 4, y + 1, x + 4, y + 1, "leaf1"); } art.obj(ell(CX + 8, 66, 3.8, 4.6), ["wood0", "wood2", "gold1"], "ball"); art.obj(box(CX + 4, 60, 8, 3), R.wood, "v"); },
};
function scene(art: Art, seed: string) {
  art.gradient(0, 0, W, 66, ["cream2", "gold3", "cream1", "navy6", "navy6", "navy5"]);
  art.fill(ell(90, 4, 11), "cream2"); art.fill(ell(90, 4, 7), "white"); art.glow(90, 6, 42, 1.05);
  const rng = seeded(`${seed}:fence`);
  for (let x = -3; x < W + 3; x += 5) art.obj(ell(x, 60 + ((x * 7) % 5), 6, 6 + ((x * 3) % 3)), x % 3 ? R.sage : R.leaf, "ball", 0.15, "sage1");
  for (let x = 2; x < W; x += 10) { art.obj(poly([[x, 30], [x + 3, 26], [x + 6, 30], [x + 6, 66], [x, 66]]), R.paper, "v", 0.1, "tan1"); }
  art.rect(0, 38, W, 3, "cream0"); art.rect(0, 52, W, 3, "cream0");
  art.line(0, 37, W, 37, "tan1"); art.line(0, 51, W, 51, "tan1");
  for (let i = 0; i < 7; i++) art.spark(rng.int(4, W - 4), rng.int(58, 66), i % 2 ? "cream2" : "gold2", 1);
  art.gradient(0, 70, W, 32, ["wood0", "wood1", "wood2", "wood3", "wood4"]);
  for (let y = 76; y < H; y += 8) art.line(0, y, W, y, "wood0");
  for (let x = (rng.int(0, 7)) % W; x < W; x += 21) art.line(x, 70, x, H, "wood0", 3);
}
function pot(art: Art) {
  art.outline(poly([[CX - 23, 72], [CX + 23, 72], [CX + 17, H - 3], [CX - 17, H - 3]]));
  art.shade(poly([[CX - 23, 72], [CX + 23, 72], [CX + 17, H - 3], [CX - 17, H - 3]]), R.terra, "ball", 0.1);
  art.obj(box(CX - 26, 66, 52, 8), R.terra, "v", 0.2);
  art.obj(ell(CX, SOIL - 2, 22, 4.2), ["umber", "wood0", "wood1"], "ball", 0.15);
  const rng = seeded("soil"); for (let i = 0; i < 28; i++) { const x = rng.int(CX - 19, CX + 19), y = rng.int(SOIL - 4, SOIL); if (ell(CX, SOIL - 2, 21, 3.6).has(x, y)) art.set(x, y, i % 3 ? "wood2" : "umber"); }
}
/** Garden keepsake: recorded growth stage only. Unknown old records keep a plain, unlabelled pot. */
export function drawGarden(cardId: string, growth: Growth, seed: string): Art {
  const art = new Art(W, H, "cream2");
  scene(art, seed);
  pot(art);
  if (growth === "seed") {
    const s = SEEDS[cardId] ?? { rx: 3, ry: 2.2, ramp: ["wood0", "wood2", "gold1"] as Ramp };
    // Shown a little oversized so a seed still reads at keepsake size.
    const rx = s.rx * 1.7, ry = s.ry * 1.7;
    art.fill(ell(CX, SOIL - 2, rx + 5, ry * 0.7 + 1), "umber");
    art.obj(ell(CX, SOIL - 3 - ry * 0.3, rx, ry), s.ramp, "ball", 0.15, "umber");
    if (s.mark) art.line(CX - rx + 2, SOIL - 3 - ry * 0.3, CX + rx - 2, SOIL - 3 - ry * 0.3, s.mark, 2);
    art.spark(CX + Math.round(rx) + 5, SOIL - Math.round(ry) - 8, "cream2", 1);
  } else if (growth === "sprout") {
    (SPROUTS[cardId] ?? (a => { stem(a, 54); leaf(a, CX - 6, 55, 6, 3.4); leaf(a, CX + 7, 56, 5.6, 3.2); }))(art);
  } else {
    art.line(CX + 12, SOIL - 2, CX + 12, SOIL - 15, "wood0");
    art.obj(box(CX + 8, SOIL - 21, 10, 7), R.paper, "v", 0.1);
  }
  art.glow(78, 16, 30, 0.45);
  art.vignette(0.5);
  return art;
}
