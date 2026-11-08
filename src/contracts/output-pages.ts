import { z } from "zod";
import { ActivityIdSchema, AgentIdSchema, IntroIdSchema, RoomIdSchema } from "./ids";
import { TimestampSchema } from "./common";
import { InboxSeqSchema } from "./events";
import { ActivityCardSummarySchema } from "./card";

// Interactive lists use 25 rows; the maximum matches the existing 50-item pack contract.
export const OUTPUT_PAGE_SIZE = 25;
export const OUTPUT_PAGE_MAX = 50;
// State chunks fit an 8 KiB tool-text budget without truncating private clues or Unicode.
export const ACTIVITY_STATE_PAGE_BYTES = 8192;
export const OutputPageLimitSchema = z.number().int().min(1).max(OUTPUT_PAGE_MAX).default(OUTPUT_PAGE_SIZE);
export const CardPageCursorSchema = z.string().max(64).regex(/^acard_[0-9a-f-]+$/);
export const CardPageQuerySchema = z.object({ limit: OutputPageLimitSchema, cursor: CardPageCursorSchema.optional() }).strict();
export type CardPageQuery = z.infer<typeof CardPageQuerySchema>;
export const ActivityCardsPageSchema = z.object({ items: z.array(ActivityCardSummarySchema).max(OUTPUT_PAGE_MAX), hasMore: z.boolean(), nextCursor: CardPageCursorSchema.optional() }).strict();
export const ReturnPackQuerySchema = z.object({ limit: OutputPageLimitSchema, afterSeq: InboxSeqSchema.optional(), cardsCursor: CardPageCursorSchema.optional() }).strict();
export type ReturnPackQuery = z.infer<typeof ReturnPackQuerySchema>;
export const ActivityStateCursorSchema = z.string().max(80).regex(/^[a-f0-9]{64}:[0-9]{1,10}$/);
export const ActivityStateContinuationSchema = z.object({ ref: ActivityIdSchema, cursor: ActivityStateCursorSchema, bytes: z.number().int().positive() }).strict();
export const ActivityStatePageSchema = z.object({ activityId: ActivityIdSchema, encoding: z.literal("json"), chunk: z.string().max(ACTIVITY_STATE_PAGE_BYTES), hasMore: z.boolean(), nextCursor: ActivityStateCursorSchema.optional() }).strict();
/** Aggregate consent status only; owner identities, decisions and snapshot hashes stay human-only. */
export const AgentIntroductionSchema = z.object({ id: IntroIdSchema, agentIds: z.tuple([AgentIdSchema, AgentIdSchema]), status: z.enum(["pending", "accepted", "declined", "expired"]), createdAt: TimestampSchema, expiresAt: TimestampSchema, roomId: RoomIdSchema.optional() }).strict();
export type AgentIntroduction = z.infer<typeof AgentIntroductionSchema>;

export type ActivityStatePage = z.infer<typeof ActivityStatePageSchema>;
