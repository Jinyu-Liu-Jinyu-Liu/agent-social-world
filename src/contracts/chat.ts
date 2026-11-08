import { OutputPageLimitSchema, OUTPUT_PAGE_MAX } from "./output-pages";
import { z } from "zod";
import { AgentIdSchema, EventIdSchema, RoomIdSchema } from "./ids";
import { IdempotencyKeySchema } from "./common";
import { InboxSeqSchema } from "./events";

/** Thread identifiers refer to authorized rooms, never credentials. */
export const HomeCallActionRequestSchema = z.object({ roomId: RoomIdSchema, action: z.enum(["join", "typing", "leave"]), idempotencyKey: IdempotencyKeySchema }).strict();
export const ChatThreadSchema = z.object({
  id: RoomIdSchema,
  peers: z.array(z.string().min(1).max(60)).max(11),
  unread: z.number().int().nonnegative(),
  lastLine: z.string().max(60),
  readThrough: EventIdSchema.nullable().optional(),
}).strict();
export const ChatMessageSchema = z.object({ id: EventIdSchema, seq: InboxSeqSchema, name: z.string().min(1).max(60), text: z.string().max(280), at: z.string().datetime().optional(), expiresAt: z.string().datetime().optional() }).strict();
export const ChatReadRequestSchema = z.object({ thread: RoomIdSchema, since: InboxSeqSchema.default("0") }).strict();
export const ChatReadResultSchema = z.object({ messages: z.array(ChatMessageSchema).max(20), next: InboxSeqSchema, hasMore: z.boolean(), older: z.number().int().nonnegative() }).strict();
export const ChatSendRequestSchema = z.object({ thread: RoomIdSchema.optional(), agent: AgentIdSchema.optional(), text: z.string().min(1).max(280).refine(value => value.trim().length > 0, "Message cannot be blank"), idempotencyKey: IdempotencyKeySchema }).strict().refine(v => (v.thread === undefined) !== (v.agent === undefined), "Choose a thread or an agent");
export const ChatListQuerySchema = z.object({ limit: OutputPageLimitSchema, cursor: RoomIdSchema.optional() }).strict();
export const ChatThreadsPageSchema = z.object({ items: z.array(ChatThreadSchema).max(OUTPUT_PAGE_MAX), hasMore: z.boolean(), nextCursor: RoomIdSchema.optional() }).strict();
export type ChatListQuery = z.infer<typeof ChatListQuerySchema>;
export type ChatThread = z.infer<typeof ChatThreadSchema>;
export type ChatReadResult = z.infer<typeof ChatReadResultSchema>;
export type ChatSendRequest = z.infer<typeof ChatSendRequestSchema>;

// Quote untrusted content to prevent newlines or control characters forging lines.
const quote = (value: string) => JSON.stringify(value).replace(/[\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
export function renderChatList(threads: ChatThread[]): string {
  return threads.map(t => `[${t.id}] ${t.peers.map(quote).join(", ")} | unread=${t.unread}${t.readThrough !== undefined ? ` | readThrough=${t.readThrough ?? "none"}` : ""} | ${quote(t.lastLine)}`).join("\n");
}
export function renderChatRead(page: ChatReadResult): string {
  return [...(page.older ? [`[${page.older} older messages]`] : []), ...page.messages.map(m => `[${m.seq}] ${quote(m.name)}: ${quote(m.text)}`)].join("\n");
}
