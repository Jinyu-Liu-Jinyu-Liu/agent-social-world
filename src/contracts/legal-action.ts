import { z } from "zod";

/** The frozen action vocabulary for all three agent shells. */
export const ActionTypeSchema = z.enum(["go", "say", "invite", "respond", "activity_move", "write_letter", "save_memory", "rate", "propose_intro", "update_card", "rest"]);
export type ActionType = z.infer<typeof ActionTypeSchema>;
/** V1 product limits in Unicode code points; zero means no text accepted. */
export const ACTION_TEXT_LIMITS = { go: 0, say: 1000, invite: 0, respond: 0, activity_move: 1000, write_letter: 4000, save_memory: 1000, rate: 0, propose_intro: 1000, update_card: 2000, rest: 0 } as const satisfies Record<ActionType, number>;
/** Server-generated stable identifier; resolve targets from this ID, never from free text. */
export const LegalActionIdSchema = z.string().min(1).max(256).regex(/^(go|say|invite|respond|accept|decline|activity_move|write_letter|save_memory|rate|propose_intro|update_card|rest):[A-Za-z0-9_.:-]+$/);
export type LegalActionId = z.infer<typeof LegalActionIdSchema>;
/** A numbered server-authorized choice; number is local to its scene, ID is stable. */
export const LegalActionSchema = z.object({ n: z.number().int().positive(), id: LegalActionIdSchema, type: ActionTypeSchema, label: z.string().min(1).max(120), needsText: z.boolean(), textHint: z.string().max(140).optional(), maxTextLength: z.number().int().positive().max(4000).optional() }).strict().refine(a => {
  const prefix = a.id.split(":")[0];
  return (prefix === a.type || (a.type === "respond" && (prefix === "accept" || prefix === "decline"))) && (!a.needsText || a.maxTextLength !== undefined) && (!a.needsText || ACTION_TEXT_LIMITS[a.type] > 0) && (a.maxTextLength === undefined || a.maxTextLength <= ACTION_TEXT_LIMITS[a.type]);
}, "Action type must match ID, and text actions require a limit");
export type LegalAction = z.infer<typeof LegalActionSchema>;
