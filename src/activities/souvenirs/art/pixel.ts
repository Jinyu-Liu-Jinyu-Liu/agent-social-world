import { createHash } from "node:crypto";

/**
 * Pixel-art toolkit for souvenir pictures.
 * Palette: 48 colours k-means sampled from Penny's plaza/outdoors/library art (near-blacks swapped for
 * warm browns), the contract colours (outline, cream, gold, sage, teal, terracotta) and six muted accents.
 */
export const HEX = {
  ink: "#312422", umber: "#4d3027", out: "#604331", bark: "#5e443b",
  wood0: "#7c503d", wood1: "#955736", wood2: "#b0653c", wood3: "#bc724d", wood4: "#cd7d54", wood5: "#dc8958",
  terra0: "#733f24", terra1: "#bd8168", terra2: "#c0896f", terra3: "#d4a990",
  tan0: "#987061", tan1: "#ab7c6a", tan2: "#c0948a",
  cream0: "#e5ba9b", cream1: "#f6cba3", cream2: "#f9e8c4", white: "#fffbed",
  gold0: "#d37a39", gold1: "#f0a253", gold2: "#f9c070", gold3: "#e6c588",
  leaf0: "#394829", leaf1: "#5c6729", leaf2: "#7a813c", leaf3: "#97992f", leaf4: "#9f9f52", leaf5: "#bdb530", leaf6: "#cbc060",
  sage0: "#273633", sage1: "#425b43", sage2: "#5a6e43", sage3: "#526b61",
  teal0: "#4e7c74", teal1: "#80aaa4",
  navy0: "#16314e", navy1: "#183c73", navy2: "#2c5395", navy3: "#57667d", navy4: "#657fa8", navy5: "#7e9ac8", navy6: "#b3d0e7",
  slate: "#313e4d", dusk: "#47475d", plum0: "#5c525f", plum1: "#6e4a6b", plum2: "#9a86a8",
  stone0: "#78615f", stone1: "#84787e", stone2: "#a48786", stone3: "#b1aaae",
  red0: "#7a2e2e", red1: "#9e3b3b", red2: "#c97c7c",
} as const;
export type Colour = keyof typeof HEX;
export type Ramp = readonly Colour[];
const NAMES = Object.keys(HEX) as Colour[];
const INDEX = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<Colour, number>;
const RGB = NAMES.map(n => [1, 3, 5].map(i => parseInt(HEX[n].slice(i, i + 2), 16)));

export const R = {
  wood: ["bark", "wood0", "wood1", "wood2", "wood3", "wood4"],
  oak: ["wood0", "wood1", "wood3", "wood5", "gold2"],
  terra: ["terra0", "wood2", "wood3", "terra1", "terra3"],
  cream: ["terra3", "cream0", "cream1", "cream2", "white"],
  paper: ["cream0", "cream1", "cream2", "white"],
  gold: ["wood1", "gold0", "gold1", "gold2", "cream2"],
  leaf: ["leaf0", "leaf1", "leaf2", "leaf3", "leaf5", "leaf6"],
  sage: ["sage0", "sage1", "sage2", "leaf2", "leaf4"],
  teal: ["sage3", "teal0", "teal1", "navy6"],
  water: ["navy1", "navy2", "navy4", "teal1", "navy6"],
  navy: ["navy0", "navy1", "navy2", "navy4", "navy5", "navy6"],
  stone: ["plum0", "stone0", "stone1", "stone3", "cream2"],
  silver: ["navy3", "stone1", "stone3", "navy6", "white"],
  plum: ["dusk", "plum1", "plum2", "cream1"],
  red: ["red0", "red1", "red2", "cream1"],
  rose: ["red1", "red2", "cream0", "cream2"],
  copper: ["terra0", "wood2", "gold0", "gold1", "gold2"],
} as const satisfies Record<string, Ramp>;

/** A region of the pixel grid; pixel centres are tested so edges stay crisp. */
export type Shape = { x0: number; y0: number; x1: number; y1: number; has: (x: number, y: number) => boolean };
export const box = (rawX: number, rawY: number, rawW: number, rawH: number): Shape => {
  const x = Math.round(rawX), y = Math.round(rawY), w = Math.max(1, Math.round(rawW)), h = Math.max(1, Math.round(rawH));
  return { x0: x, y0: y, x1: x + w - 1, y1: y + h - 1, has: (a, b) => a >= x && a < x + w && b >= y && b < y + h };
};
export const ell = (cx: number, cy: number, rx: number, ry = rx): Shape => ({
  x0: Math.floor(cx - rx), y0: Math.floor(cy - ry), x1: Math.ceil(cx + rx), y1: Math.ceil(cy + ry),
  has: (a, b) => ((a + 0.5 - cx) / rx) ** 2 + ((b + 0.5 - cy) / ry) ** 2 <= 1,
});
export const round = (x: number, y: number, w: number, h: number, r: number): Shape => ({
  ...box(x, y, w, h),
  has: (a, b) => {
    if (a < x || a >= x + w || b < y || b >= y + h) return false;
    const dx = Math.max(x + r - a - 0.5, a + 0.5 - (x + w - r), 0), dy = Math.max(y + r - b - 0.5, b + 0.5 - (y + h - r), 0);
    return dx * dx + dy * dy <= r * r;
  },
});
export const poly = (points: readonly (readonly [number, number])[]): Shape => {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const x0 = Math.floor(Math.min(...xs)), y0 = Math.floor(Math.min(...ys)), x1 = Math.ceil(Math.max(...xs)), y1 = Math.ceil(Math.max(...ys));
  const width = x1 - x0 + 1, mask = new Uint8Array(width * (y1 - y0 + 1));
  // Rasterised once up front: painting and outlining query the same pixels many times.
  for (let b = y0; b <= y1; b++) for (let a = x0; a <= x1; a++) {
    const px = a + 0.5, py = b + 0.5; let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i], [xj, yj] = points[j];
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) mask[(b - y0) * width + a - x0] = 1;
  }
  return { x0, y0, x1, y1, has: (a, b) => a >= x0 && a <= x1 && b >= y0 && b <= y1 && mask[(b - y0) * width + a - x0] === 1 };
};
export const or = (...shapes: Shape[]): Shape => ({
  x0: Math.min(...shapes.map(s => s.x0)), y0: Math.min(...shapes.map(s => s.y0)), x1: Math.max(...shapes.map(s => s.x1)), y1: Math.max(...shapes.map(s => s.y1)),
  has: (a, b) => shapes.some(s => s.has(a, b)),
});
export const minus = (a: Shape, b: Shape): Shape => ({ ...a, has: (x, y) => a.has(x, y) && !b.has(x, y) });
export const and = (a: Shape, b: Shape): Shape => ({ ...a, has: (x, y) => a.has(x, y) && b.has(x, y) });

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x: number, y: number) => BAYER[(((y % 4) + 4) % 4) * 4 + (((x % 4) + 4) % 4)] / 16 + 1 / 32;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const nearest = (r: number, g: number, b: number) => {
  let best = 0, score = Infinity;
  RGB.forEach(([a, c, d], i) => { const s = (a - r) ** 2 * 3 + (c - g) ** 2 * 4 + (d - b) ** 2 * 2; if (s < score) { score = s; best = i; } });
  return best;
};
const tintTable = (target: readonly number[], amount: number) => RGB.map(([r, g, b]) => nearest(r + (target[0] - r) * amount, g + (target[1] - g) * amount, b + (target[2] - b) * amount));
const WARM = tintTable([249, 192, 112], 0.42), SHADE = tintTable([77, 48, 39], 0.42), COOL = tintTable([44, 83, 149], 0.45);

export type ShadeMode = "ball" | "v" | "h" | "belly";
export class Art {
  readonly px: Uint8Array;
  constructor(readonly w: number, readonly h: number, background: Colour = "cream2") { this.px = new Uint8Array(w * h).fill(INDEX[background]); }
  set(x: number, y: number, c: Colour) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = INDEX[c]; }
  index(x: number, y: number) { return this.px[y * this.w + x]; }
  rect(x: number, y: number, w: number, h: number, c: Colour) { const left = Math.round(x), top = Math.round(y); for (let b = top; b < top + Math.round(h); b++) for (let a = left; a < left + Math.round(w); a++) this.set(a, b, c); }
  fill(s: Shape, c: Colour) { this.each(s, (x, y) => this.set(x, y, c)); }
  private each(s: Shape, fn: (x: number, y: number) => void) { for (let y = Math.max(0, s.y0); y <= Math.min(this.h - 1, s.y1); y++) for (let x = Math.max(0, s.x0); x <= Math.min(this.w - 1, s.x1); x++) if (s.has(x, y)) fn(x, y); }
  /** Bayer-dithered ramp; light comes from the upper left, the shared key-light direction. */
  shade(s: Shape, ramp: Ramp, mode: ShadeMode = "ball", bias = 0) {
    const sw = Math.max(1, s.x1 - s.x0), sh = Math.max(1, s.y1 - s.y0);
    this.each(s, (x, y) => {
      const nx = (x - s.x0) / sw, ny = (y - s.y0) / sh;
      const v = mode === "v" ? 1 - ny : mode === "h" ? 1 - nx : mode === "belly" ? ny : 1 - Math.sqrt((nx - 0.34) ** 2 + (ny - 0.28) ** 2) * 1.32;
      this.set(x, y, this.pick(ramp, v + bias, x, y));
    });
  }
  pick(ramp: Ramp, v: number, x: number, y: number): Colour {
    const p = clamp(v) * (ramp.length - 1), i = Math.min(ramp.length - 1, Math.floor(p));
    return ramp[Math.min(ramp.length - 1, i + (p - i > bayer(x, y) ? 1 : 0))];
  }
  /** Shaded object with the dark brown outline used across Penny's art. */
  obj(s: Shape, ramp: Ramp, mode: ShadeMode = "ball", bias = 0, outline: Colour = "out") { this.outline(s, outline); this.shade(s, ramp, mode, bias); }
  outline(s: Shape, c: Colour = "out") {
    for (let y = s.y0 - 1; y <= s.y1 + 1; y++) for (let x = s.x0 - 1; x <= s.x1 + 1; x++) if (!s.has(x, y) && (s.has(x - 1, y) || s.has(x + 1, y) || s.has(x, y - 1) || s.has(x, y + 1))) this.set(x, y, c);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: Colour, dash = 0) {
    const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1));
    for (let i = 0; i <= steps; i++) if (!dash || i % (dash * 2) < dash) this.set(Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps), c);
  }
  /** Stops run from the bottom of the area to its top. */
  gradient(x: number, y: number, w: number, h: number, stops: Ramp) { for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) this.set(a, b, this.pick(stops, 1 - (b - y) / Math.max(1, h - 1), a, b)); }
  /** See-through overlay made of dither, for mist, nebulae and soft light. */
  veil(s: Shape, c: Colour, density: number) { this.each(s, (x, y) => { if (density > bayer(x, y)) this.set(x, y, c); }); }
  /** Radial mist that thins out toward its edge, for nebulae and soft weather. */
  haze(cx: number, cy: number, rx: number, ry: number, c: Colour, density: number) {
    this.each(ell(cx, cy, rx, ry), (x, y) => { const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2; if (density * (1 - d) > bayer(x, y)) this.set(x, y, c); });
  }
  private tint(cx: number, cy: number, r: number, table: number[], strength: number) {
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(this.h - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(this.w - 1, Math.ceil(cx + r)); x++) {
      const falloff = 1 - Math.sqrt((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2) / r;
      if (falloff > 0 && falloff * strength > bayer(x, y)) this.px[y * this.w + x] = table[this.px[y * this.w + x]];
    }
  }
  /** Warm dithered light pooled over whatever is already painted (the single key light). */
  glow(cx: number, cy: number, r: number, strength = 1.2) { this.tint(cx, cy, r, WARM, strength); }
  dim(cx: number, cy: number, r: number, strength = 1.2) { this.tint(cx, cy, r, SHADE, strength); }
  chill(cx: number, cy: number, r: number, strength = 1.2) { this.tint(cx, cy, r, COOL, strength); }
  /** Darken toward the corners so the eye settles on the subject. */
  vignette(strength = 0.75) {
    const cx = this.w / 2, cy = this.h / 2, reach = Math.sqrt(cx * cx + cy * cy);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const d = Math.sqrt((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2) / reach;
      if ((d - 0.68) * 3.1 * strength > bayer(x, y)) this.px[y * this.w + x] = SHADE[this.px[y * this.w + x]];
    }
  }
  sprite(rows: readonly string[], x: number, y: number, map: Record<string, Colour>) { rows.forEach((row, b) => [...row].forEach((ch, a) => { const c = map[ch]; if (c) this.set(x + a, y + b, c); })); }
  /** Copy another picture, optionally treating one colour as transparent. */
  blit(src: Art, ox: number, oy: number, skip?: Colour) { const key = skip === undefined ? -1 : INDEX[skip]; for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) if (src.px[y * src.w + x] !== key && ox + x >= 0 && oy + y >= 0 && ox + x < this.w && oy + y < this.h) this.px[(oy + y) * this.w + ox + x] = src.px[y * src.w + x]; }
  spark(x: number, y: number, c: Colour = "white", arm = 1) { this.set(x, y, c); for (let i = 1; i <= arm; i++) { this.set(x + i, y, c); this.set(x - i, y, c); this.set(x, y + i, c); this.set(x, y - i, c); } }
}

/** Deterministic decoration stream; only ever varies placement of ornaments. */
export function seeded(seed: string) {
  const digest = createHash("sha256").update(seed).digest();
  let state = digest.readUInt32BE(0) | 1;
  const next = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state / 0x100000000; };
  return { digest, next, int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)) };
}

// PNG output. A small fixed-Huffman DEFLATE keeps bytes identical across zlib builds and CPU types.
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = (bytes: Uint8Array) => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const LENGTHS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DISTS = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DEXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
function deflate(raw: Uint8Array): Uint8Array {
  const out: number[] = [0x78, 0xda]; let bitBuf = 0, bitCount = 0;
  const flush = () => { while (bitCount >= 8) { out.push(bitBuf & 255); bitBuf >>>= 8; bitCount -= 8; } };
  const bits = (value: number, count: number) => { bitBuf |= value << bitCount; bitCount += count; flush(); };
  const huffman = (code: number, count: number) => { let rev = 0; for (let i = 0; i < count; i++) if (code & (1 << i)) rev |= 1 << (count - 1 - i); bits(rev, count); };
  const symbol = (s: number) => { if (s < 144) huffman(0x30 + s, 8); else if (s < 256) huffman(0x190 + s - 144, 9); else if (s < 280) huffman(s - 256, 7); else huffman(0xc0 + s - 280, 8); };
  bits(1, 1); bits(1, 2);
  const head = new Int32Array(1 << 12).fill(-1), prev = new Int32Array(raw.length);
  const hashAt = (i: number) => ((raw[i] * 67) ^ (raw[i + 1] * 257) ^ (raw[i + 2] * 1031)) & 0xfff;
  for (let i = 0; i < raw.length;) {
    let bestLen = 0, bestDist = 0;
    if (i + 2 < raw.length) {
      const hash = hashAt(i); let candidate = head[hash], chain = 24;
      while (candidate >= 0 && i - candidate <= 32768 && chain-- > 0) {
        let length = 0; while (length < 258 && i + length < raw.length && raw[candidate + length] === raw[i + length]) length++;
        if (length > bestLen) { bestLen = length; bestDist = i - candidate; if (length === 258) break; }
        candidate = prev[candidate];
      }
    }
    if (bestLen >= 3) {
      let l = LENGTHS.length - 1; while (LENGTHS[l] > bestLen) l--;
      symbol(257 + l); if (LEXTRA[l]) bits(bestLen - LENGTHS[l], LEXTRA[l]);
      let d = DISTS.length - 1; while (DISTS[d] > bestDist) d--;
      huffman(d, 5); if (DEXTRA[d]) bits(bestDist - DISTS[d], DEXTRA[d]);
      for (let n = 0; n < bestLen; n++, i++) if (i + 2 < raw.length) { const h = hashAt(i); prev[i] = head[h]; head[h] = i; }
    } else {
      symbol(raw[i]);
      if (i + 2 < raw.length) { const h = hashAt(i); prev[i] = head[h]; head[h] = i; }
      i++;
    }
  }
  symbol(256); if (bitCount) { out.push(bitBuf & 255); bitBuf = 0; bitCount = 0; }
  let a = 1, b = 0; for (const byte of raw) { a = (a + byte) % 65521; b = (b + a) % 65521; }
  out.push(b >>> 8, b & 255, a >>> 8, a & 255);
  return Uint8Array.from(out);
}
/** Indexed PNG holding only the colours this picture uses, most frequent first. */
export function encodePng(art: Art, scale = 1): Uint8Array {
  const counts = new Map<number, number>(); for (const p of art.px) counts.set(p, (counts.get(p) ?? 0) + 1);
  const order = [...counts.keys()].sort((p, q) => counts.get(q)! - counts.get(p)! || p - q);
  const remap = new Map(order.map((p, i) => [p, i]));
  // Whole-pixel upscaling keeps art crisp even in a viewer that smooths the embedded bitmap.
  const width = art.w * scale, height = art.h * scale, raw = new Uint8Array((width + 1) * height);
  for (let y = 0, o = 0; y < art.h; y++) for (let r = 0; r < scale; r++) { raw[o++] = 0; for (let x = 0; x < art.w; x++) for (let c = 0; c < scale; c++) raw[o++] = remap.get(art.px[y * art.w + x])!; }
  const chunk = (type: string, data: Uint8Array) => {
    const body = new Uint8Array(4 + data.length); body.set([...type].map(c => c.charCodeAt(0))); body.set(data, 4);
    const crc = crc32(body), full = new Uint8Array(4 + body.length + 4), view = new DataView(full.buffer);
    view.setUint32(0, data.length); full.set(body, 4); view.setUint32(8 + data.length, crc);
    return full;
  };
  const ihdr = new Uint8Array(13), header = new DataView(ihdr.buffer); header.setUint32(0, width); header.setUint32(4, height); ihdr.set([8, 3, 0, 0, 0], 8);
  const parts = [Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10), chunk("IHDR", ihdr), chunk("PLTE", Uint8Array.from(order.flatMap(p => RGB[p]))), chunk("IDAT", deflate(raw)), chunk("IEND", new Uint8Array())];
  const png = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0)); let at = 0; for (const p of parts) { png.set(p, at); at += p.length; }
  return png;
}
export const pngHref = (art: Art) => `data:image/png;base64,${Buffer.from(encodePng(art, 2)).toString("base64")}`;
const safeLabel = (label: string) => label.replace(/[&<>"']/g, "");
/** Self-contained SVG around raster layers: no scripts, external references or text elements. */
export function svgDocument(width: number, height: number, label: string, layers: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${safeLabel(label)}" shape-rendering="crispEdges">${layers}</svg>`;
}
export const pixelImage = (href: string, x: number, y: number, w: number, h: number, inner = "") => `<image href="${href}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none" image-rendering="pixelated">${inner}</image>`;
/** Single-layer picture. `viewW`/`viewH` keep the contract's suggested viewBox while the grid stays square. */
export function pictureSvg(art: Art, label: string, viewW = art.w, viewH = art.h): string { return svgDocument(viewW, viewH, label, pixelImage(pngHref(art), 0, 0, viewW, viewH)); }
