import { Art, box, ell, minus, or, poly, R, type Colour, type Ramp } from "./pixel";

/** Small subject drawings shared by the book, stage and film scenes. */
export function boat(art: Art, x: number, y: number) {
  art.obj(poly([[x - 14, y - 2], [x + 14, y - 2], [x + 8, y + 7], [x - 8, y + 7]]), R.paper, "v", 0.1);
  art.obj(poly([[x - 7, y - 3], [x, y - 17], [x + 7, y - 3]]), R.paper, "h", 0.2);
  art.line(x, y - 16, x, y - 3, "cream0");
  for (let a = x - 18; a < x + 18; a += 6) art.line(a, y + 9, a + 3, y + 9, "navy5");
}
export function letter(art: Art, x: number, y: number) {
  art.obj(box(x - 13, y - 8, 26, 17), R.paper, "v", 0.1);
  art.line(x - 13, y - 8, x, y + 2, "out"); art.line(x + 13, y - 8, x, y + 2, "out");
  art.obj(ell(x, y + 2, 2.6), R.red);
}
export function lantern(art: Art, x: number, y: number, size = 1) {
  const w = 5 * size, h = 8 * size;
  art.line(x, y - h - 4, x, y - h, "umber");
  art.obj(box(x - w, y - h, w * 2, h * 2), R.gold, "v", 0.2);
  art.fill(box(x - w + 2, y - h + 2, w * 2 - 4, h * 2 - 4), "cream2");
  art.obj(box(x - w - 1, y - h - 2, w * 2 + 2, 3), R.wood, "v"); art.obj(box(x - w - 1, y + h - 1, w * 2 + 2, 3), R.wood, "v");
  art.glow(x, y, 20 * size, 1.1);
}
export function clockFace(art: Art, x: number, y: number, r: number, handA = -0.4, handB = 2.2) {
  art.obj(ell(x, y, r), R.gold, "ball", 0.1); art.obj(ell(x, y, r - 3), R.paper, "ball", 0.25, "wood2");
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; art.set(Math.round(x + Math.cos(a) * (r - 4.4)), Math.round(y + Math.sin(a) * (r - 4.4)), "wood0"); }
  art.line(x, y, x + Math.cos(handA) * (r - 5), y + Math.sin(handA) * (r - 5), "umber"); art.line(x, y, x + Math.cos(handB) * (r - 7), y + Math.sin(handB) * (r - 7), "red1");
}
export function bell(art: Art, x: number, y: number, s = 1) {
  art.obj(poly([[x - 3 * s, y - 8 * s], [x + 3 * s, y - 8 * s], [x + 5 * s, y], [x + 8 * s, y + 6 * s], [x - 8 * s, y + 6 * s], [x - 5 * s, y]]), R.gold, "ball", 0.15);
  art.obj(ell(x, y + 7 * s, 2 * s), R.copper);
  art.obj(box(x - s, y - 11 * s, 2 * s, 3 * s), R.wood);
}
export function umbrella(art: Art, x: number, y: number, ramp: Ramp = R.red) {
  const canopy = minus(ell(x, y, 19, 16), box(x - 22, y, 44, 22));
  art.obj(canopy, ramp, "h", 0.18);
  for (const d of [-8, 8]) art.line(x, y - 15, x + d * 2, y, ramp[0]);
  art.line(x, y - 15, x, y + 20, "umber"); art.line(x, y + 20, x + 4, y + 22, "umber"); art.line(x + 4, y + 22, x + 6, y + 20, "umber");
}
export function hill(art: Art, y: number, ramp: Ramp, w = art.w) { art.shade({ x0: 0, y0: y - 6, x1: w - 1, y1: art.h - 1, has: (a, b) => b >= y + Math.sin(a / 13) * 2.5 - Math.sin(a / 5) }, ramp, "v", -0.1); }
export function littleTree(art: Art, x: number, y: number, s = 1) {
  art.obj(box(x - s, y - 12 * s, 2 * s + 1, 12 * s), R.wood, "h");
  art.obj(or(ell(x, y - 18 * s, 9 * s, 8 * s), ell(x - 6 * s, y - 13 * s, 5 * s), ell(x + 6 * s, y - 13 * s, 5 * s)), R.leaf, "ball", 0.08);
}
export function miniHouse(art: Art, x: number, y: number) {
  art.obj(box(x - 9, y - 12, 18, 13), R.paper, "v", 0.15);
  art.obj(poly([[x - 12, y - 11], [x, y - 22], [x + 12, y - 11]]), R.red, "h", 0.15);
  art.fill(box(x - 2, y - 8, 4, 9), "wood1"); art.fill(box(x - 7, y - 8, 4, 4), "gold2"); art.fill(box(x + 3, y - 8, 4, 4), "gold2"); art.glow(x - 5, y - 6, 12, 0.7);
}
export function whale(art: Art, x: number, y: number, ramp: Ramp = R.navy) {
  art.obj(or(ell(x - 4, y, 26, 13), poly([[x + 16, y - 10], [x + 36, y - 16], [x + 40, y - 24], [x + 42, y - 13], [x + 32, y + 2], [x + 18, y + 9]])), ramp, "belly", 0.1);
  art.fill(ell(x - 18, y - 2, 2), "white"); art.set(x - 18, y - 2, "umber");
  art.line(x - 28, y + 3, x - 12, y + 7, "umber");
  for (let i = 0; i < 4; i++) art.line(x - 10 + i * 6, y + 7, x - 6 + i * 6, y + 12 - i, ramp[1]);
  art.fill(ell(x - 2, y + 5, 12, 4), "navy6");
}
export function ribbonScrap(art: Art, x: number, y: number, w: number, h: number, c: Colour) { art.obj(box(x, y, w, h), [c, c, c, "cream2"], "v", 0.1); }
