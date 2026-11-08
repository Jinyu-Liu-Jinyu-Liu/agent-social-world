import { Art, ell, seeded, type Colour } from "./pixel";

export type Rarity = "common" | "rare" | "epic" | "legendary";
/** Margins of the keepsake mat around the picture; the wider bottom holds the rarity seal. */
export const MAT = { side: 7, top: 7, bottom: 11 };
/** Decorative only, out of 256 hash values; rarity never adds an event to the picture. */
const GLINT: Record<Rarity, number> = { common: 0, rare: 64, epic: 128, legendary: 192 };

const STYLE: Record<Rarity, { mat: Colour; grain: Colour; rule?: Colour; corner?: Colour; pin?: Colour }> = {
  common: { mat: "cream2", grain: "cream1" },
  rare: { mat: "cream2", grain: "cream1", rule: "teal1", corner: "teal0" },
  epic: { mat: "cream2", grain: "gold3", rule: "plum2", corner: "gold0", pin: "plum1" },
  legendary: { mat: "gold3", grain: "gold2", rule: "gold0", corner: "gold0", pin: "white" },
};
function corner(out: Art, x: number, y: number, flipX: number, flipY: number, c: Colour, pin?: Colour) {
  for (let i = 0; i < 5; i++) { out.set(x + i * flipX, y, c); out.set(x, y + i * flipY, c); }
  if (pin) { out.set(x + flipX, y + flipY, pin); out.set(x + flipX * 2, y + flipY, c); out.set(x + flipX, y + flipY * 2, c); }
}
function seal(out: Art, cx: number, cy: number, rarity: Rarity) {
  if (rarity === "common") { out.fill(ell(cx, cy, 2.2), "cream0"); out.set(Math.floor(cx) - 1, Math.floor(cy) - 1, "white"); return; }
  if (rarity === "rare") { out.obj(ell(cx, cy, 3.6), ["teal0", "teal1", "navy6", "white"]); return; }
  if (rarity === "epic") { out.obj(ell(cx, cy, 3.8), ["gold0", "gold1", "gold2", "white"]); out.spark(Math.floor(cx), Math.floor(cy), "plum1", 1); return; }
  const x = Math.floor(cx), y = Math.floor(cy);
  for (const [dx, dy] of [[0, -5], [0, 5], [-5, 0], [5, 0]] as const) out.line(x, y, x + dx, y + dy, "out");
  for (let i = -4; i <= 4; i++) { const reach = 4 - Math.abs(i); for (let j = -reach; j <= reach; j++) out.set(x + i, y + j, Math.abs(i) + Math.abs(j) < 2 ? "white" : "gold1"); }
  out.outline(ell(cx, cy, 5.2, 5.2), "gold3");
}
/** Wrap a finished picture in a small keepsake mat. */
export function postcard(picture: Art, rarity: Rarity, seed: string): Art {
  const style = STYLE[rarity], w = picture.w + MAT.side * 2, h = picture.h + MAT.top + MAT.bottom;
  const out = new Art(w, h, style.mat), rng = seeded(`${seed}:mat`);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if ((x * 7 + y * 13) % 11 === 0 || rng.next() < 0.05) out.set(x, y, style.grain);
  out.rect(0, 0, w, 1, "out"); out.rect(0, h - 1, w, 1, "out"); out.rect(0, 0, 1, h, "out"); out.rect(w - 1, 0, 1, h, "out");
  out.rect(1, h - 2, w - 2, 1, "terra3"); out.rect(w - 2, 1, 1, h - 2, "terra3");
  const left = MAT.side, top = MAT.top, right = left + picture.w - 1, bottom = top + picture.h - 1;
  out.rect(left - 1, top - 1, picture.w + 2, 1, "out"); out.rect(left - 1, bottom + 1, picture.w + 2, 1, "out"); out.rect(left - 1, top - 1, 1, picture.h + 2, "out"); out.rect(right + 1, top - 1, 1, picture.h + 2, "out");
  out.rect(left, bottom + 2, picture.w, 1, "cream0");
  out.blit(picture, left, top);
  if (style.rule) { out.rect(3, 3, w - 6, 1, style.rule); out.rect(3, h - 4, w - 6, 1, style.rule); out.rect(3, 3, 1, h - 6, style.rule); out.rect(w - 4, 3, 1, h - 6, style.rule); }
  if (style.corner) { corner(out, 2, 2, 1, 1, style.corner, style.pin); corner(out, w - 3, 2, -1, 1, style.corner, style.pin); corner(out, 2, h - 3, 1, -1, style.corner, style.pin); corner(out, w - 3, h - 3, -1, -1, style.corner, style.pin); }
  seal(out, w / 2, h - MAT.bottom / 2 + 0.5, rarity);
  if (rng.digest[31] < GLINT[rarity]) out.spark(w - 12, 4, "white", 2);
  return out;
}
