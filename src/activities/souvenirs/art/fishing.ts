import { Art, box, ell, minus, or, poly, R, seeded, type Colour, type Ramp, type Shape } from "./pixel";

const W = 106, H = 102;
type Spec = { len: number; tall: number; body: Ramp; fin: Colour; tail: "fork" | "round" | "fan"; marks?: "scales" | "bars" | "spots" | "speckle" | "stars" | "moon"; lean?: number };
/** Per-species looks for the fish the record says was caught. */
const SPECIES: Record<string, Spec> = {
  "silver-minnow": { len: 46, tall: 15, body: ["stone1", "stone3", "navy6", "white"], fin: "navy5", tail: "fork", marks: "scales" },
  "willow-carp": { len: 58, tall: 28, body: ["leaf1", "leaf2", "leaf4", "gold3", "cream2"], fin: "wood2", tail: "round", marks: "scales" },
  "pebble-perch": { len: 50, tall: 24, body: ["stone0", "stone1", "stone3", "cream2"], fin: "wood3", tail: "fork", marks: "bars" },
  "reed-roach": { len: 50, tall: 20, body: ["sage2", "leaf2", "leaf4", "cream2"], fin: "red1", tail: "fork", marks: "scales" },
  "copper-dace": { len: 52, tall: 17, body: ["terra0", "wood2", "gold0", "gold2", "cream2"], fin: "red2", tail: "fork", marks: "scales" },
  "rain-goby": { len: 42, tall: 19, body: ["navy2", "navy4", "navy5", "navy6", "white"], fin: "plum2", tail: "round", marks: "speckle" },
  "moonfin-trout": { len: 66, tall: 22, body: ["sage1", "sage2", "stone3", "cream2", "white"], fin: "cream2", tail: "fan", marks: "moon" },
  "amber-pike": { len: 82, tall: 18, body: ["terra0", "wood2", "gold0", "gold2", "cream2"], fin: "wood1", tail: "fan", marks: "spots" },
  "mist-salmon": { len: 74, tall: 25, body: ["red1", "red2", "cream0", "cream2", "white"], fin: "red2", tail: "fork", marks: "scales" },
  "star-koi": { len: 66, tall: 28, body: ["wood5", "cream0", "cream2", "white"], fin: "gold1", tail: "fan", marks: "stars" },
  "lake-guardian": { len: 96, tall: 44, body: ["sage0", "sage1", "sage3", "teal0", "teal1", "cream1"], fin: "teal1", tail: "fan", marks: "scales", lean: -3 },
};
const FALLBACK: Ramp[] = [["stone0", "stone1", "stone3", "cream2"], ["terra0", "wood2", "gold1", "cream2"], ["sage1", "sage2", "leaf4", "cream2"], ["navy2", "navy4", "navy6", "white"]];
const profile = (t: number) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.8);

function backdrop(art: Art, seed: string) {
  art.gradient(0, 0, W, 54, ["gold3", "gold2", "cream1", "cream2", "navy6", "navy6"]);
  art.fill(ell(20, 50, 34, 8), "leaf4"); art.fill(ell(90, 53, 30, 8), "sage2"); art.fill(ell(56, 56, 30, 6), "leaf2");
  art.gradient(0, 56, W, 46, ["navy2", "navy2", "navy4", "teal1", "gold3"]);
  const rng = seeded(`${seed}:lake`);
  for (let i = 0; i < 26; i++) { const x = rng.int(0, W - 8), y = rng.int(60, H - 3), l = rng.int(3, 9); art.line(x, y, x + l, y, i % 3 ? "navy6" : "gold2"); }
  art.glow(30, 40, 42, 0.9); art.glow(30, 64, 30, 0.8);
  for (let f = 0; f < 5; f++) { const x = 72 + f * 8; for (let y = 0; y < 16 + f * 7; y++) { const leafy = (y + f) % 3 === 0; art.set(x + Math.round(Math.sin(y / 5 + f) * 1.5), y, leafy ? "leaf3" : "leaf1"); } }
  art.obj(or(ell(92, -2, 26, 15), ell(72, 6, 10, 7), ell(83, 11, 8, 6), ell(99, 12, 9, 6)), R.leaf, "v", 0.15, "sage0");
  for (let y = 2; y < 14; y += 3) for (let x = 66 + y; x < W; x += 7) art.set(x, y, "leaf6");
}
function bodyShape(cx: number, cy: number, s: Spec): Shape {
  const top: [number, number][] = [], under: [number, number][] = [], x0 = cx - s.len / 2;
  for (let i = 0; i <= 26; i++) { const t = i / 26, half = (s.tall / 2) * profile(t), x = x0 + t * s.len * 0.86, y = cy + (s.lean ?? 0) * t; top.push([x, y - half]); under.push([x, y + half * 1.05]); }
  return poly([...top, ...under.reverse()]);
}
function tailShape(cx: number, cy: number, s: Spec): Shape {
  const x = cx + s.len * 0.36, y = cy + (s.lean ?? 0), reach = s.len * 0.24, spread = s.tall * 0.62;
  if (s.tail === "fork") return poly([[x, y], [x + reach, y - spread], [x + reach * 0.62, y], [x + reach, y + spread]]);
  if (s.tail === "round") return or(poly([[x, y - 3], [x + reach * 0.8, y - spread * 0.8], [x + reach, y], [x + reach * 0.8, y + spread * 0.8], [x, y + 3]]), ell(x + reach * 0.62, y, reach * 0.42, spread * 0.8));
  return poly([[x, y - 2], [x + reach * 0.55, y - spread], [x + reach * 1.05, y - spread * 0.65], [x + reach * 0.82, y], [x + reach * 1.05, y + spread * 0.65], [x + reach * 0.55, y + spread], [x, y + 2]]);
}
function eye(art: Art, x: number, y: number, r = 2) { art.fill(ell(x, y, r + 0.6), "out"); art.fill(ell(x, y, r), "cream2"); art.fill(ell(x + 0.4, y + 0.3, r * 0.56), "umber"); art.set(Math.floor(x), Math.floor(y) - 1, "white"); }
function marks(art: Art, body: Shape, cx: number, cy: number, s: Spec, seed: string) {
  const rng = seeded(`${seed}:marks`), x0 = cx - s.len / 2;
  if (s.marks === "scales") for (let y = body.y0; y <= body.y1; y++) for (let x = body.x0 + 12; x <= body.x1; x++) if (body.has(x, y) && (x + (y % 6 < 3 ? 0 : 3)) % 6 === 0 && y % 3 === 0) art.set(x, y, s.body[0]);
  if (s.marks === "bars") for (let i = 1; i < 6; i++) { const x = Math.round(x0 + (i / 6) * s.len * 0.8); for (let y = body.y0; y < cy + 4; y++) if (body.has(x, y)) { art.set(x, y, "umber"); art.set(x + 1, y, "plum0"); } }
  if (s.marks === "spots" || s.marks === "speckle") for (let i = 0; i < 40; i++) { const x = rng.int(body.x0 + 8, body.x1), y = rng.int(body.y0, body.y1); if (body.has(x, y)) art.set(x, y, s.marks === "spots" ? "umber" : "white"); }
  if (s.marks === "moon") for (let i = 0; i < 22; i++) { const x = rng.int(body.x0 + 10, body.x1 - 3), y = rng.int(body.y0, Math.round(cy)); if (body.has(x, y)) { art.set(x, y, "umber"); art.set(x + 1, y, "out"); } }
  if (s.marks === "stars") for (const [dx, dy, c] of [[-16, -6, "gold1"], [-3, -9, "gold0"], [9, -4, "gold1"], [16, 4, "gold0"], [-9, 4, "red1"], [2, 5, "gold1"]] as const) art.spark(Math.round(cx + dx), Math.round(cy + dy), c, 2);
}
function eel(art: Art, spec: Spec) {
  const spine = (t: number): [number, number] => [14 + t * 78, 45 + Math.sin(t * Math.PI * 2.4 + 0.5) * 9 + t * 7];
  const upper: [number, number][] = [], lower: [number, number][] = [];
  for (let i = 0; i <= 44; i++) { const t = i / 44, [x, y] = spine(t), half = 5.5 - t * 4.6; upper.push([x, y - half]); lower.push([x, y + half]); }
  const body = or(poly([...upper, ...lower.reverse()]), ell(spine(0)[0], spine(0)[1], 7.5, 6.2));
  const [hx, hy] = spine(0);
  art.outline(body); art.shade(body, spec.body, "belly");
  // Glassy highlights run along the back so the body reads as translucent.
  for (let i = 3; i < 42; i += 2) { const [x, y] = spine(i / 44), half = 5.5 - (i / 44) * 4.6; art.set(Math.round(x), Math.round(y - half + 1), i % 4 === 1 ? "white" : "navy6"); art.set(Math.round(x), Math.round(y + half - 1), "navy2"); }
  for (let i = 8; i < 36; i += 6) { const [x, y] = spine(i / 44); art.set(Math.round(x), Math.round(y), "teal1"); art.set(Math.round(x) + 1, Math.round(y), "white"); }
  eye(art, hx - 3, hy - 1.5);
  art.line(hx - 7, hy + 2, hx - 2, hy + 3, "umber");
}
/** Fishing keepsake: exactly the recorded fish, held on the line above the lake. */
export function drawFishing(fishCaught: string, seed: string): Art {
  const art = new Art(W, H, "cream2");
  backdrop(art, seed);
  if (fishCaught === "blueglass-eel") {
    art.line(9, 0, 9, 42, "umber");
    eel(art, { len: 84, tall: 10, body: ["navy2", "navy4", "navy6", "white"], fin: "navy5", tail: "round" });
  } else {
    const known = SPECIES[fishCaught];
    const hash = seeded(fishCaught).digest[0];
    const spec: Spec = known ?? { len: 54, tall: 20, body: FALLBACK[hash % FALLBACK.length], fin: "wood2", tail: "fork", marks: "scales" };
    const cx = 50 + (fishCaught === "lake-guardian" ? 6 : 0), cy = fishCaught === "lake-guardian" ? 52 : 46, head = cx - spec.len / 2 + spec.len * 0.13, headY = cy - spec.tall * 0.18;
    art.line(head - 7, 0, head - 7, headY - 2, "umber"); art.line(head - 7, headY - 2, head - 4, headY + 1, "umber");
    const body = bodyShape(cx, cy, spec), tail = tailShape(cx, cy, spec);
    const fin = poly([[cx - spec.len * 0.14, cy - spec.tall * 0.42], [cx - spec.len * 0.06, cy - spec.tall * 0.86], [cx + spec.len * 0.16, cy - spec.tall * 0.72], [cx + spec.len * 0.26, cy - spec.tall * 0.3]]);
    const belly = poly([[cx - spec.len * 0.1, cy + spec.tall * 0.4], [cx + spec.len * 0.02, cy + spec.tall * 0.82], [cx + spec.len * 0.14, cy + spec.tall * 0.42]]);
    const finRamp: Ramp = [spec.body[0], spec.fin, spec.fin, spec.body[spec.body.length - 1]];
    art.obj(tail, finRamp, "h", 0.1); art.obj(fin, finRamp, "v"); art.obj(belly, finRamp, "v", -0.1);
    art.outline(body); art.shade(body, spec.body, "belly", 0.04);
    marks(art, body, cx, cy, spec, seed);
    art.line(head + spec.len * 0.14, headY - spec.tall * 0.24, head + spec.len * 0.11, headY + spec.tall * 0.34, spec.body[0]);
    eye(art, head + 3, headY - 1, fishCaught === "lake-guardian" ? 3.2 : 2);
    art.line(head - 4, headY + 3, head, headY + 3, "umber");
    if (fishCaught === "moonfin-trout") { const crescent = minus(ell(cx + 2, cy - spec.tall * 0.84, 10, 8), ell(cx + 6, cy - spec.tall * 0.72, 9, 7.5)); art.outline(crescent); art.fill(crescent, "white"); art.spark(Math.round(cx - 5), Math.round(cy - spec.tall * 0.9), "gold2", 1); }
    if (fishCaught === "mist-salmon") { art.haze(cx + spec.len * 0.42, cy, 22, 15, "cream2", 1.1); art.haze(cx + spec.len * 0.5, cy, 13, 9, "white", 0.8); }
    if (fishCaught === "lake-guardian") { for (let i = 0; i < 4; i++) art.line(head - 5, headY + 4 + i, head - 12 - i * 3, headY + 9 + i * 3, "cream1", 2); for (let x = body.x0 + 10; x < body.x1 - 4; x += 5) { art.fill(box(x, body.y0 + 1, 3, 2), "leaf2"); art.set(x + 1, body.y0, "leaf3"); } art.glow(head + 3, headY - 2, 10, 1); }
    if (fishCaught === "amber-pike") { art.line(head - 8, headY + 1, head + 4, headY + 1, "umber"); art.line(head - 8, headY + 2, head + 2, headY + 2, "gold1"); }
  }
  for (const [x, y] of [[24, 66], [78, 69], [34, 72], [66, 74], [52, 68]]) art.spark(x, y, "white", 1);
  art.glow(26, 28, 34, 0.5);
  art.vignette(0.5);
  return art;
}
