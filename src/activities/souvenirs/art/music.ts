import { Art, box, ell, or, poly, R, seeded, type Colour, type Ramp } from "./pixel";
import { bell, lantern } from "./motifs";
import { cloud, moon } from "./sky";

const W = 106, H = 102;
type Mood = { sky: Ramp; staff: Colour; note: Colour };
const MORNING: Mood = { sky: ["cream2", "gold3", "cream1", "navy6", "navy5"], staff: "wood1", note: "wood0" };
const WARM: Mood = { sky: ["gold2", "gold1", "wood5", "wood3", "wood1"], staff: "cream1", note: "cream2" };
const RAINY: Mood = { sky: ["stone3", "stone1", "plum0", "dusk", "slate"], staff: "cream0", note: "cream1" };
const BLUE: Mood = { sky: ["plum2", "navy4", "navy2", "navy1", "navy0"], staff: "navy6", note: "white" };
const NIGHT: Mood = { sky: ["plum1", "dusk", "slate", "navy0", "navy0"], staff: "navy5", note: "gold2" };
const VIOLIN: Ramp = ["terra0", "wood2", "gold0", "gold1"];

function note(art: Art, x: number, y: number, c: Colour, flag = true) { art.fill(ell(x, y, 2.6, 2), c); art.rect(x + 2, y - 8, 1, 8, c); if (flag) art.line(x + 3, y - 8, x + 6, y - 4, c); }
function staffRow(art: Art, top: number, m: Mood, seed: string) {
  const wave = (x: number) => Math.sin(x / 14 + top) * 3;
  for (let i = 0; i < 5; i++) for (let x = 0; x < W; x++) art.set(x, Math.round(top + i * 3 + wave(x)), m.staff);
  const rng = seeded(`${seed}:${top}`);
  for (let x = 8; x < W - 6; x += rng.int(11, 18)) note(art, x, Math.round(top + rng.int(0, 4) * 3 + wave(x)), m.note, rng.next() < 0.6);
}
const stars = (art: Art, seed: string, count: number, bottom: number) => { const rng = seeded(`${seed}:music-stars`); for (let i = 0; i < count; i++) art.set(rng.int(1, W - 2), rng.int(1, bottom), i % 3 ? "cream2" : "gold3"); };
function boatRow(art: Art, y: number) { for (const x of [18, 53, 86]) { art.obj(poly([[x - 9, y - 1], [x + 9, y - 1], [x + 5, y + 5], [x - 5, y + 5]]), R.paper, "v", 0.1); art.obj(poly([[x - 5, y - 2], [x, y - 11], [x + 5, y - 2]]), R.paper, "h", 0.2); } }
function violin(art: Art, x: number, y: number) {
  art.obj(or(ell(x, y + 11, 13, 11), ell(x, y - 6, 10, 9), box(x - 6, y - 2, 12, 8)), VIOLIN, "ball", 0.1);
  art.fill(box(x - 2, y - 17, 4, 34), "umber"); art.fill(ell(x - 5, y + 3, 1.2, 3), "umber"); art.fill(ell(x + 5, y + 3, 1.2, 3), "umber");
  art.obj(box(x - 2, y - 31, 4, 15), R.wood, "h"); art.obj(ell(x, y - 33, 3.4, 2.6), R.wood); for (let i = 0; i < 4; i++) art.line(x - 1 + i * 0.7, y - 30, x - 1 + i * 0.7, y + 13, "cream1");
}
const PIECES: Record<string, { mood: Mood; draw: (art: Art, seed: string) => void }> = {
  "morning-bells": { mood: MORNING, draw: art => { art.glow(78, 16, 36, 1.1); bell(art, 39, 44, 1.4); bell(art, 68, 49, 1.1); art.line(26, 28, 82, 34, "wood1"); } },
  "soft-rain-waltz": { mood: RAINY, draw: (art, seed) => { const rng = seeded(`${seed}:rain`); for (let i = 0; i < 90; i++) { const x = rng.int(0, W - 1), y = rng.int(0, H - 4); art.line(x, y, x - 1, y + 2, "navy5"); } violin(art, 53, 52); art.glow(52, 52, 30, 0.6); } },
  windowlight: { mood: WARM, draw: art => { art.obj(box(30, 16, 46, 54), R.oak, "v", 0.1); art.gradient(33, 19, 40, 48, ["cream2", "gold3", "navy6"]); art.line(53, 19, 53, 66, "wood1"); art.line(33, 42, 72, 42, "wood1"); art.glow(53, 42, 42, 1.3); for (let i = 0; i < 3; i++) art.veil(poly([[33 + i * 14, 70], [43 + i * 14, 70], [28 + i * 18, 102], [12 + i * 18, 102]]), "cream2", 0.28); } },
  "paper-boats": { mood: MORNING, draw: art => { art.gradient(0, 58, W, 44, ["navy2", "navy4", "teal1", "navy6"]); boatRow(art, 58); art.glow(30, 16, 40, 0.9); } },
  "evening-hush": { mood: { sky: ["gold2", "wood5", "red2", "plum1", "navy1"], staff: "cream1", note: "cream2" }, draw: art => { art.fill(box(0, 80, W, 22), "sage0"); art.fill(poly([[0, 80], [30, 66], [62, 80]]), "sage1"); art.spark(76, 18, "cream2", 1); note(art, 53, 44, "cream2", false); art.glow(52, 62, 26, 0.8); } },
  "little-steps": { mood: MORNING, draw: art => { for (let i = 0; i < 6; i++) art.obj(box(8 + i * 15, 82 - i * 10, 16, 20 + i * 10), R.oak, "v", 0.1); for (let i = 0; i < 6; i++) { art.fill(ell(15 + i * 15, 76 - i * 10, 2.2, 1.5), "umber"); art.fill(ell(13 + i * 15, 73 - i * 10, 0.9), "umber"); art.fill(ell(18 + i * 15, 73 - i * 10, 0.9), "umber"); } } },
  "lantern-song": { mood: NIGHT, draw: art => { lantern(art, 53, 50, 1.6); for (const [x, y] of [[22, 28], [36, 16], [74, 18], [86, 30], [22, 60], [84, 64]] as const) note(art, x, y, "gold2"); } },
  "blue-hour": { mood: BLUE, draw: art => { art.fill(box(0, 74, W, 28), "navy1"); art.obj(box(8, 76, 90, 20), R.paper, "v", 0.1); for (let x = 12; x < 96; x += 8) { art.line(x, 76, x, 95, "stone1"); if ((x + 4) % 24 !== 0) art.rect(x + 5, 76, 4, 12, "umber"); } moon(art, 72, 26, 9, ["navy5", "navy6", "cream2", "white"]); } },
  "cloud-violin": { mood: { sky: ["cream2", "navy6", "navy5", "navy4"], staff: "wood2", note: "wood1" }, draw: art => { cloud(art, 53, 80, 88, ["stone3", "navy6", "cream2", "white"]); violin(art, 53, 42); art.glow(32, 26, 30, 0.6); } },
  "starlit-lullaby": { mood: NIGHT, draw: (art, seed) => { stars(art, seed, 44, 80); moon(art, 53, 44, 17); art.fill(ell(60, 40, 15), "navy0"); note(art, 40, 42, "cream2"); note(art, 70, 30, "gold2"); } },
  "moonlit-chorus": { mood: NIGHT, draw: (art, seed) => { stars(art, seed, 30, 50); moon(art, 53, 26, 15); art.line(0, 62, W, 58, "umber"); for (let i = 0; i < 7; i++) { const x = 10 + i * 14, y = 57 - i * 0.6; art.obj(ell(x, y, 4, 4.5), R.plum, "ball", 0.15); art.set(x - 1, y - 1, "cream2"); art.line(x + 3, y - 3, x + 5, y - 6, "gold2"); note(art, x + 2, y - 13 - (i % 3) * 3, "gold2", false); } } },
  "song-of-comets": { mood: NIGHT, draw: (art, seed) => { stars(art, seed, 40, 70); for (let i = 0; i < 40; i++) { const x = 90 - i * 1.6, y = 16 + i * 0.9; art.set(Math.round(x), Math.round(y), i < 12 ? "white" : i < 26 ? "navy6" : "navy4"); art.set(Math.round(x), Math.round(y) + 1, "navy4"); } art.glow(90, 16, 14, 1.3); art.spark(90, 16, "white", 3); for (let i = 1; i < 4; i++) note(art, 92 - i * 18, 34 + i * 12, "gold2"); } },
};
/** Music keepsake: staves and notes are decoration, the scene is the piece the card names. */
export function drawMusic(cardId: string, seed: string): Art {
  const art = new Art(W, H, "cream2"), piece = PIECES[cardId] ?? { mood: MORNING, draw: (a: Art) => bell(a, 53, 44, 1.4) };
  art.gradient(0, 0, W, H, piece.mood.sky);
  staffRow(art, 72, piece.mood, seed);
  piece.draw(art, seed);
  art.vignette(0.45);
  return art;
}
