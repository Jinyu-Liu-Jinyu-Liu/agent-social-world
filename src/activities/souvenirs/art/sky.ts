import { Art, box, ell, or, poly, R, seeded, type Colour, type Ramp, type Shape } from "./pixel";

export const SKY_W = 106, SKY_H = 102;
export type Weather = "clear" | "clouds" | "fog" | "drizzle" | "rain" | "snow" | "wind" | "unknown";
export type Period = "night" | "dawn" | "day" | "dusk";
/** An unrecorded hour falls back to a plain night sky: the picture claims no specific time. */
export const periodOf = (hour?: number): Period => hour === undefined ? "night" : hour >= 21 || hour < 5 ? "night" : hour < 7 ? "dawn" : hour < 17 ? "day" : "dusk";

type Palette = { clear: Ramp; grey: Ramp; hill: Ramp; ground: Ramp; star: number; cloud: Ramp };
const PALETTES: Record<Period, Palette> = {
  night: { clear: ["plum1", "dusk", "slate", "navy1", "navy0", "navy0"], grey: ["stone0", "plum0", "dusk", "slate", "slate"], hill: ["sage0", "sage1", "sage1", "sage3", "sage2"], ground: ["sage1", "sage3"], star: 1, cloud: ["dusk", "plum0", "stone1", "stone3"] },
  dawn: { clear: ["cream2", "gold2", "red2", "plum2", "navy4", "navy2"], grey: ["cream0", "stone2", "stone1", "plum0"], hill: ["sage1", "sage2", "leaf2", "leaf4"], ground: ["sage1", "sage2"], star: 0.3, cloud: ["plum2", "red2", "cream0", "cream2"] },
  day: { clear: ["cream2", "navy6", "navy5", "navy4", "navy2"], grey: ["cream1", "stone3", "stone2", "stone1"], hill: ["sage2", "leaf2", "leaf3", "leaf5"], ground: ["leaf2", "leaf3"], star: 0, cloud: ["stone3", "navy6", "cream2", "white"] },
  dusk: { clear: ["gold2", "gold1", "wood4", "red2", "plum1", "dusk", "navy1"], grey: ["gold3", "terra1", "tan0", "plum0", "dusk"], hill: ["sage0", "sage1", "sage2", "leaf2"], ground: ["sage1", "sage2"], star: 0.55, cloud: ["plum1", "tan0", "red2", "cream0"] },
};
const OVERCAST = new Set<Weather>(["clouds", "fog", "drizzle", "rain", "snow"]);

export function cloud(art: Art, cx: number, cy: number, width: number, ramp: Ramp) {
  const r = width / 5, blob = or(ell(cx - r * 1.7, cy + r * 0.3, r), ell(cx - r * 0.5, cy - r * 0.45, r * 1.25), ell(cx + r * 0.9, cy - r * 0.1, r * 1.1), ell(cx + r * 2, cy + r * 0.4, r * 0.8), box(Math.round(cx - r * 2.3), Math.round(cy + r * 0.1), Math.round(r * 4.8), Math.ceil(r)));
  art.shade(blob, ramp, "v");
}
export function moon(art: Art, cx: number, cy: number, r: number, ramp: Ramp = ["terra3", "cream0", "cream1", "cream2", "white"]) {
  art.glow(cx, cy, r * 2.4, 1.05);
  art.shade(ell(cx, cy, r), ramp, "ball", 0.12);
  art.fill(ell(cx + r * 0.3, cy - r * 0.22, r * 0.2), ramp[1]);
  art.fill(ell(cx - r * 0.34, cy + r * 0.36, r * 0.28), ramp[1]);
  art.fill(ell(cx + r * 0.1, cy + r * 0.5, r * 0.12), ramp[0]);
}
export function star(art: Art, x: number, y: number, big: boolean, c: Colour = "cream2") { art.spark(x, y, c, big ? 2 : 1); if (big) { art.set(x, y, "white"); art.glow(x + 0.5, y + 0.5, 6, 0.8); } }
function constellation(art: Art, points: readonly (readonly [number, number])[], links: readonly (readonly [number, number])[], line: Colour) {
  for (const [a, b] of links) art.line(points[a][0], points[a][1], points[b][0], points[b][1], line, 2);
  points.forEach(([x, y], i) => star(art, x, y, i % 2 === 0, i % 2 === 0 ? "white" : "cream2"));
}
const twinkle = (art: Art, seed: string, count: number, top: number, bottom: number) => {
  const rng = seeded(`${seed}:stars`), shades: Colour[] = ["cream2", "gold3", "navy6", "stone3", "white"];
  for (let i = 0; i < count; i++) {
    const x = rng.int(2, SKY_W - 3), y = rng.int(top, bottom), c = shades[rng.int(0, 4)];
    if (rng.next() < 0.12) art.spark(x, y, c, 1); else art.set(x, y, c);
  }
};
const hillTop = (x: number) => 80 - Math.sin(x / 24 + 0.9) * 5 - Math.sin(x / 9) * 1.2;
/** Star Hill foreground: the observatory's warm door is the scene's key light. */
function hillside(art: Art, p: Palette) {
  const land: Shape = { x0: 0, y0: 70, x1: SKY_W - 1, y1: SKY_H - 1, has: (x, y) => y >= hillTop(x) };
  art.shade(land, p.hill, "v", 0);
  art.outline({ ...land, has: (x, y) => land.has(x, y) && y < SKY_H }, "sage0");
  const dome = or(ell(24, 74, 9, 8), box(15, 74, 18, 8));
  art.obj(dome, R.stone, "ball", 0.05, "umber");
  art.line(24, 66, 19, 76, "out");
  art.fill(box(21, 76, 5, 6), "gold2"); art.fill(box(22, 77, 3, 5), "cream2");
  art.outline(box(21, 76, 5, 6), "umber");
  art.glow(23.5, 80, 18, 1.1);
  for (const leg of [77, 82, 87]) art.line(82, 76, leg, 90, "wood1");
  art.line(77, 91, 87, 91, "bark");
  const tube = poly([[73, 74], [89, 66], [91, 70], [75, 79]]);
  art.obj(tube, R.wood, "v", 0.1, "umber");
  art.fill(poly([[86, 67], [89, 66], [91, 70], [88, 71]]), "gold1");
  // Picnic blanket and stepping stones: the small, warm things that were there that night.
  const blanket = poly([[46, 90], [66, 87], [72, 96], [50, 99]]);
  art.obj(blanket, R.red, "v", 0.1, "umber");
  for (let y = 88; y < 100; y += 3) for (let x = 46; x < 74; x += 3) if (blanket.has(x, y) && (x + y) % 2 === 0) { art.set(x, y, "cream1"); art.set(x + 1, y, "cream1"); }
  for (const [x, y, r] of [[30, 90, 3.2], [38, 96, 3.6], [28, 99, 3]] as const) art.obj(ell(x, y, r, r * 0.6), R.stone, "ball", 0.1, "sage0");
  art.glow(60, 92, 16, 0.65);
  const rng = seeded("hill-tufts");
  for (let i = 0; i < 14; i++) { const x = rng.int(1, SKY_W - 2), y = rng.int(88, SKY_H - 2); art.set(x, y, p.ground[1]); art.set(x + 1, y - 1, p.ground[0]); }
}

type Draw = (art: Art, p: Palette) => void;
const EVENTS: Record<string, Draw> = {
  "evening-star": art => { art.glow(28, 60, 18, 1.2); art.spark(28, 60, "white", 4); art.fill(ell(28, 60, 1.6), "white"); },
  "northward-lantern": art => {
    constellation(art, [[20, 54], [30, 44], [44, 42], [57, 34], [66, 19]], [[0, 1], [1, 2], [2, 3], [3, 4]], "navy4");
    art.glow(66, 19, 14, 1.3); art.line(66, 13, 72, 19, "gold2"); art.line(72, 19, 66, 25, "gold2"); art.line(66, 25, 60, 19, "gold2"); art.line(60, 19, 66, 13, "gold2"); art.spark(66, 19, "white", 2);
  },
  "silver-arc": art => { const rng = seeded("silver-arc"); for (let i = 0; i < 300; i++) { const t = rng.next(), a = Math.PI * (0.95 + t * 0.85), r = 56 + (rng.next() - 0.5) * 16, x = 60 + Math.cos(a) * r, y = 74 + Math.sin(a) * r; if (y < 72) art.set(Math.round(x), Math.round(y), rng.next() < 0.4 ? "white" : "navy5"); } },
  "cloud-gap": (art, p) => { const c = p.cloud; cloud(art, 18, 18, 42, c); cloud(art, 90, 26, 44, c); cloud(art, 20, 46, 34, c); cloud(art, 92, 56, 32, c); twinkle(art, "gap", 14, 22, 54); art.glow(55, 38, 16, 0.75); },
  "quiet-comet": art => {
    for (let i = 0; i < 44; i++) { const t = i / 44, x = 78 - i * 1.15, y = 16 + i * 0.72, r = 1 + t * 3.5; for (let j = -r; j <= r; j += 0.5) if ((1 - t) * 1.1 > ((Math.floor(x * 3 + j * 7) & 7) / 8)) art.set(Math.round(x + j * 0.45), Math.round(y - j * 0.8), t < 0.2 ? "white" : t < 0.5 ? "navy6" : "navy4"); }
    art.glow(78, 16, 10, 1.1); art.fill(ell(78, 16, 2.4), "white");
  },
  "distant-spark": art => { art.spark(58, 30, "white", 1); art.line(58, 30, 58, 30, "white"); for (const r of [6, 11]) for (let a = 0; a < 24; a += 2) art.set(Math.round(58 + Math.cos(a / 12 * Math.PI) * r), Math.round(30 + Math.sin(a / 12 * Math.PI) * r), r === 6 ? "navy5" : "navy3"); },
  "swan-constellation": art => constellation(art, [[68, 12], [50, 30], [24, 56], [28, 20], [76, 44]], [[0, 1], [1, 2], [3, 1], [1, 4]], "navy5"),
  "falling-ember": art => { for (let i = 0; i < 42; i++) { const x = 86 - i * 0.9, y = 8 + i, w = Math.max(1, 3 - Math.floor(i / 16)); art.rect(Math.round(x), Math.round(y), w, 2, i < 14 ? "white" : i < 26 ? "gold2" : "gold0"); } art.glow(50, 46, 12, 1.2); for (const [x, y] of [[44, 54], [52, 56], [41, 47], [56, 49]]) art.set(x, y, "gold1"); },
  "violet-nebula": art => { art.haze(52, 36, 40, 26, "plum1", 1.25); art.haze(60, 30, 26, 16, "plum2", 0.9); art.haze(42, 44, 18, 10, "red2", 0.55); art.haze(58, 28, 12, 7, "cream0", 0.8); twinkle(art, "nebula", 26, 14, 58); },
  "twin-moons": art => { moon(art, 69, 26, 15); moon(art, 35, 16, 8.5, ["plum2", "stone3", "cream0", "cream2", "white"]); },
  "midnight-crown": art => { const pts = [0, 1, 2, 3, 4, 5, 6].map(i => { const a = Math.PI * (1.08 + (i * 0.84) / 6); return [Math.round(53 + Math.cos(a) * 30), Math.round(46 + Math.sin(a) * 26)] as const; }); pts.slice(0, 6).forEach(([x, y], i) => art.line(x, y, pts[i + 1][0], pts[i + 1][1], "gold1", 2)); pts.forEach(([x, y], i) => { art.spark(x, y, i === 3 ? "white" : "gold2", i === 3 ? 3 : 1); if (i === 3) art.glow(x, y, 14, 1.2); }); },
  "sky-whale": art => {
    const back = [[12, 34], [22, 22], [44, 14], [66, 16], [84, 26], [94, 22], [103, 10], [100, 20], [104, 30], [90, 36], [74, 48], [50, 56], [28, 54], [14, 46]] as const;
    art.haze(52, 36, 50, 30, "navy1", 0.9); art.veil(poly(back), "navy2", 0.45); art.haze(46, 50, 26, 7, "navy5", 0.7);
    back.forEach(([x, y], i) => { const [nx, ny] = back[(i + 1) % back.length]; art.line(x, y, nx, ny, "navy6", 2); });
    art.line(14, 44, 32, 40, "navy6", 1); art.line(46, 53, 42, 65, "navy5", 2); art.line(42, 65, 60, 53, "navy5", 2);
    back.forEach(([x, y], i) => star(art, x, y, i % 3 === 0, i % 3 === 0 ? "white" : "gold2"));
    star(art, 26, 33, true, "gold2"); art.glow(48, 34, 44, 0.42);
  },
};
function weatherLayer(art: Art, kind: Weather | undefined, p: Palette, seed: string) {
  const rng = seeded(`${seed}:weather`);
  if (kind === "clouds" || kind === "rain" || kind === "drizzle" || kind === "snow") { const c: Ramp = kind === "clouds" ? p.cloud : [p.cloud[0], p.cloud[1], p.cloud[1], p.cloud[2]]; for (let i = 0; i < 5; i++) cloud(art, rng.int(4, SKY_W - 4), rng.int(4, 24), rng.int(30, 48), c); }
  if (kind === "fog") for (let i = 0; i < 4; i++) art.veil(box(0, 44 + i * 10, SKY_W, 8), i % 2 ? "cream1" : "stone3", 0.34 + i * 0.1);
  if (kind === "drizzle" || kind === "rain") { const drops = kind === "rain" ? 170 : 62, length = kind === "rain" ? 3 : 2; for (let i = 0; i < drops; i++) { const x = rng.int(0, SKY_W - 1), y = rng.int(8, SKY_H - 2); art.line(x, y, x - 1, y + length, kind === "rain" ? "navy5" : "navy6"); } }
  if (kind === "snow") for (let i = 0; i < 78; i++) { const x = rng.int(0, SKY_W - 1), y = rng.int(6, SKY_H - 2), big = rng.next() < 0.25; art.set(x, y, "white"); if (big) { art.set(x + 1, y, "white"); art.set(x, y + 1, "cream2"); } }
  if (kind === "wind") for (let i = 0; i < 9; i++) { const x = rng.int(0, SKY_W - 22), y = rng.int(14, 74), length = rng.int(10, 22); for (let n = 0; n < length; n++) art.set(x + n, y + Math.round(Math.sin(n / 3.5) * 1.3), n % 5 === 4 ? p.cloud[1] : p.cloud[3]); art.set(x + length, y - 2, p.cloud[3]); art.set(x + length + 1, y - 3, p.cloud[3]); }
}
/** Stargazing keepsake. The card id names the sky event; hour and weather come from the observation. */
export function drawStargazing(input: { cardId: string; seed: string; hour?: number; weather?: Weather }): Art {
  const art = new Art(SKY_W, SKY_H, "navy0"), period = periodOf(input.hour), p = PALETTES[period];
  art.gradient(0, 0, SKY_W, 84, input.weather && OVERCAST.has(input.weather) ? p.grey : p.clear);
  if (p.star > 0 && (!input.weather || !OVERCAST.has(input.weather) || input.weather === "snow")) twinkle(art, input.seed, Math.round(58 * p.star), 3, 70);
  weatherLayer(art, input.weather === "fog" ? undefined : input.weather, p, input.seed);
  EVENTS[input.cardId]?.(art, p);
  hillside(art, p);
  if (input.weather === "fog") weatherLayer(art, "fog", p, input.seed);
  art.vignette(0.55);
  return art;
}

const WALK: Record<string, (art: Art) => void> = {
  "night-sky-walk-1": art => { moon(art, 70, 24, 13); art.fill(ell(14, 72, 8, 4), "gold2"); art.glow(14, 72, 20, 1.2); for (let i = 0; i < 5; i++) art.line(18 + i * 3, 66 - i * 3, 58 + i * 2, 30 + i * 2, "gold3", 2); },
  "night-sky-walk-2": art => { for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 - Math.PI / 2, x = Math.round(53 + Math.cos(a) * 25), y = Math.round(38 + Math.sin(a) * 22); art.spark(x, y, i === 0 ? "white" : "gold3", 1); if (i % 3 === 0) art.line(x, y, x + (i % 2 ? 7 : -6), y + 5, "navy5", 1); } art.glow(53, 38, 12, 0.9); art.fill(ell(53, 38, 3), "cream2"); },
  "night-sky-walk-3": art => { for (const r of [13, 22, 31, 40]) for (let a = 0; a < 18; a++) if ((a + r) % 3) { const t = (a / 18) * Math.PI * 1.1 + r * 0.12; art.set(Math.round(53 + Math.cos(t) * r), Math.round(28 + Math.sin(t) * r * 0.82), r % 2 ? "navy5" : "navy6"); } art.glow(53, 28, 12, 1.2); art.spark(53, 28, "white", 3); },
  "night-sky-walk-4": art => { art.spark(84, 12, "white", 2); art.glow(84, 12, 10, 1.1); for (let i = 0; i < 9; i++) art.line(82 - i * 7, 15 + i * 6, 79 - i * 7, 18 + i * 6, i % 2 ? "gold2" : "cream2"); art.spark(26, 66, "gold2", 1); },
};
/** Night sky walk along the lantern wall. No weather is recorded for this place, so none is drawn. */
export function drawNightWalk(cardId: string, seed: string): Art {
  const art = new Art(SKY_W, SKY_H, "navy0"), p = PALETTES.night;
  art.gradient(0, 0, SKY_W, 84, p.clear);
  twinkle(art, seed, 48, 3, 62);
  WALK[cardId]?.(art);
  art.shade(box(0, 72, SKY_W, 30), p.hill, "v", 0.05);
  art.obj(box(-1, 74, SKY_W + 2, 11), R.wood, "v", -0.08, "umber");
  for (let row = 0; row < 3; row++) for (let x = (row % 2) * 4 - 6; x < SKY_W; x += 9) art.line(x, 75 + row * 4, x, 77 + row * 4, "umber");
  art.line(0, 78, SKY_W, 78, "umber"); art.line(0, 82, SKY_W, 82, "umber");
  for (const x of [16, 54, 92]) { art.line(x, 62, x, 74, "umber"); art.line(x - 1, 62, x + 1, 62, "umber"); art.obj(box(x - 3, 56, 7, 7), R.gold, "v", 0.2, "umber"); art.set(x, 59, "white"); art.glow(x + 0.5, 62, 13, 1.2); }
  const path = poly([[26, 102], [44, 85], [64, 85], [84, 102]]);
  art.shade(path, ["wood0", "stone0", "stone2", "tan2"], "v", 0.2);
  for (let y = 88; y < 102; y += 4) art.line(32, y, 78, y, "wood0", 2);
  for (const x of [16, 54, 92]) art.glow(x + 0.5, 92, 15, 0.8);
  const rng = seeded(`${seed}:tufts`);
  for (let i = 0; i < 20; i++) { const x = rng.int(0, SKY_W - 1), y = rng.int(90, 101); if (!path.has(x, y)) { art.set(x, y, "sage3"); art.set(x + 1, y - 1, "sage2"); } }
  art.vignette(0.55);
  return art;
}
