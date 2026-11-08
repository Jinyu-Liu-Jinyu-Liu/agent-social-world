import type { DrawingPrimitive } from "../../../contracts/cocreate";
import { Art, box, ell, poly, R, seeded, type Colour, type Shape } from "./pixel";

/** Viewer drawings use the game's limited palette; each hue maps to a muted pencil and wash. */
const INK: Record<string, { stroke: Colour; wash: Colour }> = {
  "#263238": { stroke: "umber", wash: "bark" }, "#ffffff": { stroke: "white", wash: "white" },
  "#e85d75": { stroke: "red1", wash: "red2" }, "#f5b841": { stroke: "gold0", wash: "gold2" },
  "#56a96b": { stroke: "sage2", wash: "leaf4" }, "#4285cf": { stroke: "navy2", wash: "navy5" }, "#9564bf": { stroke: "plum1", wash: "plum2" },
};
const paint = (art: Art, shape: Shape, op: { color: string; fill?: string }) => { const wash = op.fill && INK[op.fill]?.wash; if (wash) art.fill(shape, wash); };
const strokeOf = (color: string) => INK[color]?.stroke;
function flatten(segments: Extract<DrawingPrimitive, { type: "path" }>["segments"]): [number, number][] {
  const points: [number, number][] = []; let x = 0, y = 0;
  for (const s of segments) {
    if (s.cmd === "M" || s.cmd === "L") points.push([s.x, s.y]);
    else for (let i = 1; i <= 14; i++) {
      const t = i / 14, u = 1 - t;
      points.push(s.cmd === "Q" ? [u * u * x + 2 * u * t * s.x1 + t * t * s.x, u * u * y + 2 * u * t * s.y1 + t * t * s.y] : [u * u * u * x + 3 * u * u * t * s.x1 + 3 * u * t * t * s.x2 + t * t * t * s.x, u * u * u * y + 3 * u * u * t * s.y1 + 3 * u * t * t * s.y2 + t * t * t * s.y]);
    }
    x = s.x; y = s.y;
  }
  return points;
}
const strokePath = (art: Art, points: [number, number][], c: Colour | undefined, ox: number, oy: number) => { if (c) for (let i = 1; i < points.length; i++) art.line(points[i - 1][0] + ox, points[i - 1][1] + oy, points[i][0] + ox, points[i][1] + oy, c); };
/** Redraw only the viewer's own primitives on the art grid; captions and text never reach this code. */
export function rasterize(art: Art, operations: readonly DrawingPrimitive[], ox: number, oy: number) {
  for (const op of operations) {
    if (op.type === "text") continue;
    if (op.type === "circle" || op.type === "ellipse" || op.type === "rect") {
      const shape = op.type === "circle" ? ell(op.cx + ox, op.cy + oy, op.r) : op.type === "ellipse" ? ell(op.cx + ox, op.cy + oy, op.rx, op.ry) : box(Math.round(op.x + ox), Math.round(op.y + oy), Math.max(1, Math.round(op.width)), Math.max(1, Math.round(op.height)));
      paint(art, shape, op); const c = strokeOf(op.color); if (c) art.outline(shape, c);
    } else if (op.type === "line") strokePath(art, [[op.x1, op.y1], [op.x2, op.y2]], strokeOf(op.color), ox, oy);
    else {
      const points: [number, number][] = op.type === "polyline" ? op.points.map(p => [p[0], p[1]]) : flatten(op.segments);
      if (op.fill) paint(art, poly(points.map(p => [p[0] + ox, p[1] + oy])), op);
      strokePath(art, points, strokeOf(op.color), ox, oy);
    }
  }
}
export function paperSheet(art: Art, x: number, y: number, w: number, h: number) {
  art.rect(x, y, w, h, "white");
  for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) if ((a * 5 + b * 11) % 37 === 0) art.set(a, b, "cream2");
}
/** Cork board with the viewer's drawing taped to it. */
export function drawDoodle(operations: readonly DrawingPrimitive[]): Art {
  const art = new Art(106, 102, "wood2"), rng = seeded("cork");
  for (let i = 0; i < 700; i++) art.set(rng.int(0, 105), rng.int(0, 101), i % 2 ? "wood1" : "wood4");
  paperSheet(art, 3, 1, 100, 100);
  rasterize(art, operations, 3, 1);
  for (const [x, y] of [[2, 0], [91, 0], [2, 95], [91, 95]] as const) art.veil(box(x, y, 13, 6), "cream0", 0.75);
  art.glow(14, 10, 60, 0.28);
  return art;
}
/** One frame for the looping filmstrip: a 100 x 100 picture of the viewer's drawing. */
export function drawFrame(operations: readonly DrawingPrimitive[]): Art { const art = new Art(100, 100, "white"); paperSheet(art, 0, 0, 100, 100); rasterize(art, operations, 0, 0); return art; }
/** Film-strip base, with point-sampled thumbnails of every frame along the bottom. */
export function drawReel(frames: readonly Art[]): Art {
  const art = new Art(106, 122, "dusk");
  art.gradient(0, 0, 106, 122, ["plum0", "dusk", "slate"]);
  art.rect(1, 1, 104, 101, "umber");
  const stripTop = 104, cell = Math.min(12, Math.floor(100 / frames.length) - 1), step = cell + 1, startX = Math.round((106 - (frames.length * step - 1)) / 2);
  art.rect(0, stripTop, 106, 18, "ink");
  for (let x = 2; x < 104; x += 6) { art.rect(x, stripTop + 1, 3, 2, "cream1"); art.rect(x, stripTop + 15, 3, 2, "cream1"); }
  frames.forEach((frame, i) => {
    const left = startX + i * step, top = stripTop + 3, size = cell;
    art.obj(box(left, top, size, 12), R.paper, "v", 0.2, "umber");
    for (let b = 0; b < 12; b++) for (let a = 0; a < size; a++) { const sx = Math.min(frame.w - 1, Math.floor((a + 0.5) * frame.w / size)), sy = Math.min(frame.h - 1, Math.floor((b + 0.5) * frame.h / 12)); const idx = frame.index(sx, sy); if (idx !== frame.index(0, 0)) art.px[(top + b) * art.w + left + a] = idx; }
  });
  return art;
}
