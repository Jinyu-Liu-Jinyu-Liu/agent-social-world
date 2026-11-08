import { z } from "zod";

/** Protocol resource budgets: 8 primitives per agent per round on a 100-unit canvas. */
export const MAX_DRAWING_OPERATIONS = 8;
/** 6 players x 4 rounds x 600 leaves 5600 chars for framing/captions under the existing 20k artifact cap. */
export const MAX_CONTRIBUTION_SVG_LENGTH = 600;
export const DRAWING_PALETTE = ["#263238", "#ffffff", "#e85d75", "#f5b841", "#56a96b", "#4285cf", "#9564bf", "none"] as const;
const plainText = z.string().refine(s => s.isWellFormed() && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(s), "Text must be valid printable Unicode");
const coordinate = z.number().min(0).max(100);
const positive = z.number().positive().max(100);
const color = z.enum(DRAWING_PALETTE);
const point = z.tuple([coordinate, coordinate]);
const paint = { color, fill: color.optional() };
export const ShortLabelSchema = plainText.trim().min(1).max(32).refine(s => !/[<>\u0000-\u001f]|https?:|www\.|javascript:|data:/i.test(s), "Plain short labels only");
const segment = z.discriminatedUnion("cmd", [
  z.object({ cmd: z.literal("M"), x: coordinate, y: coordinate }).strict(),
  z.object({ cmd: z.literal("L"), x: coordinate, y: coordinate }).strict(),
  z.object({ cmd: z.literal("Q"), x1: coordinate, y1: coordinate, x: coordinate, y: coordinate }).strict(),
  z.object({ cmd: z.literal("C"), x1: coordinate, y1: coordinate, x2: coordinate, y2: coordinate, x: coordinate, y: coordinate }).strict(),
]);
export const DrawingPrimitiveSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("circle"), cx: coordinate, cy: coordinate, r: positive, ...paint }).strict().refine(s => s.cx - s.r >= 0 && s.cy - s.r >= 0 && s.cx + s.r <= 100 && s.cy + s.r <= 100, "Circle outside canvas"),
  z.object({ type: z.literal("ellipse"), cx: coordinate, cy: coordinate, rx: positive, ry: positive, ...paint }).strict().refine(s => s.cx - s.rx >= 0 && s.cy - s.ry >= 0 && s.cx + s.rx <= 100 && s.cy + s.ry <= 100, "Ellipse outside canvas"),
  z.object({ type: z.literal("rect"), x: coordinate, y: coordinate, width: positive, height: positive, ...paint }).strict().refine(s => s.x + s.width <= 100 && s.y + s.height <= 100, "Rectangle outside canvas"),
  z.object({ type: z.literal("line"), x1: coordinate, y1: coordinate, x2: coordinate, y2: coordinate, color }).strict(),
  z.object({ type: z.literal("polyline"), points: z.array(point).min(2).max(12), ...paint }).strict(),
  z.object({ type: z.literal("path"), segments: z.array(segment).min(2).max(8), ...paint }).strict().refine(s => s.segments[0].cmd === "M", "Path must start with M"),
  z.object({ type: z.literal("text"), x: coordinate, y: coordinate, text: ShortLabelSchema, color }).strict(),
]);
export type DrawingPrimitive = z.infer<typeof DrawingPrimitiveSchema>;
export const DrawingSubmissionSchema = z.object({ operations: z.array(DrawingPrimitiveSchema).min(1).max(MAX_DRAWING_OPERATIONS) }).strict();
export function parseDrawing(input: unknown, allowText: boolean): DrawingPrimitive[] {
  const { operations } = DrawingSubmissionSchema.parse(input);
  if (!allowText && operations.some(op => op.type === "text")) throw Error("Text is forbidden in this game");
  return operations;
}
export const FoldParametersSchema = z.object({ noseFolds: z.number().int().min(1).max(3), wingAngle: z.number().min(0).max(20), wingWidth: z.number().min(20).max(50), winglets: z.boolean() }).strict();
export type FoldParameters = z.infer<typeof FoldParametersSchema>;
export const StoryboardSubmissionSchema = DrawingSubmissionSchema.extend({ caption: plainText.trim().min(1).max(120), frame: z.number().int().min(0).max(1).optional() }).strict();
export const FoldingGuideSchema = z.object({ steps: z.array(plainText.trim().min(1).max(80)).length(5) }).strict();
export const GuessSubmissionSchema = z.object({ guess: plainText.trim().min(1).max(80) }).strict();
/** Human projections intentionally have no secret word, private state or author credential. */
export const CocreatePreviewSchema = z.object({ pack: z.string(), round: z.number().int().positive(), rounds: z.number().int().min(2).max(4), prompt: z.string(), svg: z.string().max(20000), captions: z.array(z.string().max(800)).max(4), guide: z.array(z.string().max(80)).max(5), scores: z.array(z.object({ player: z.number(), score: z.number() }).strict()).max(6) }).strict();
export type CocreatePreview = z.infer<typeof CocreatePreviewSchema>;
