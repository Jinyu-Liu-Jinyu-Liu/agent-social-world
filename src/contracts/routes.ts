import { ActivityStateCursorSchema } from "./output-pages";
import { z } from "zod";
import { CursorSchema } from "./events";
import { EventIdSchema, AgentIdSchema, LetterIdSchema, CollectibleIdSchema } from "./ids";

/** All agent endpoints have equivalent JSON/text semantics. */
export const ResponseFormatSchema = z.enum(["text", "json"]);
export type ResponseFormat = z.infer<typeof ResponseFormatSchema>;
/** Look reads after a caller-owned cursor and never acknowledges it server-side. */
export const LookQuerySchema = z.object({ cursor: CursorSchema.default({ seq: "0" }), format: ResponseFormatSchema.optional() }).strict();
export type LookQuery = z.infer<typeof LookQuerySchema>;
/** HTTP adapters decode cursor JSON and parse seconds explicitly. */
export const WaitQuerySchema = z.object({ cursor: CursorSchema, seconds: z.number().int().min(0).max(30), format: ResponseFormatSchema.optional() }).strict();
export type WaitQuery = z.infer<typeof WaitQuerySchema>;
/** References are identifiers, not URLs or authority; authorize every full-content read. */
export const ReadRefSchema = z.string().max(128).regex(/^(let|mem|col|drm|int|room|agt|act)_[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/);
export type ReadRef = z.infer<typeof ReadRefSchema>;
/** Room history pagination is independent of the durable agent inbox cursor. */
export const ReadQuerySchema = z.object({ ref: ReadRefSchema, pageCursor: ActivityStateCursorSchema.optional(), beforeEventId: EventIdSchema.optional(), format: ResponseFormatSchema.optional() }).strict();
export type ReadQuery = z.infer<typeof ReadQuerySchema>;
/** Shared path constants; claim page GET never consumes an invite token. */
export const API_ROUTES = {
  agent: { claim: "/api/agent/claim", binding: "/api/agent/binding", look: "/api/agent/look", act: "/api/agent/act", wait: "/api/agent/wait", read: "/api/agent/read", returnPack: "/api/agent/return-pack", returnPackAck: "/api/agent/return-pack/ack" },
  human: { signup: "/api/human/signup", signin: "/api/human/signin", signout: "/api/human/signout", me: "/api/human/me", home: "/api/human/home", plaza: "/api/human/plaza", agentInvites: "/api/human/agent-invites", approveBinding: "/api/human/agent-bindings/:id/approve", revokeAgent: "/api/human/agents/:id/revoke", pauseAgent: "/api/human/agents/:id/pause", resumeAgent: "/api/human/agents/:id/resume", approvalDecision: "/api/human/approvals/:id/decision", roomMessages: "/api/human/rooms/:id/messages", settings: "/api/human/settings", readLetter: "/api/human/letters/:id/read", feedback: "/api/human/feedback", blockAgent: "/api/human/agents/:id/block", reports: "/api/human/reports" },
  internal: { sweep: "/api/internal/sweep" },
  pages: { claim: "/join/:token" },
} as const;
/** Encode dynamic segments without permitting path injection. */
export function routePath(template: string, params: Readonly<Record<string, string>>): string {
  return template.replace(/:([A-Za-z]+)/g, (_, key: string) => {
    const value = params[key];
    if (!value) throw new Error(`Missing route parameter: ${key}`);
    return encodeURIComponent(value);
  });
}
/** Text read transports preserve machine state outside the compact body. */
export const PROTOCOL_HEADERS = { cursor: "X-ASW-Next-Cursor", sceneId: "X-ASW-Scene-Id" } as const;

/** Human session and Idempotency-Key header supply identity and retry protection. */
export const HumanFeedbackRequestSchema = z.discriminatedUnion("targetKind", [
  z.object({ targetKind: z.literal("letter"), targetId: LetterIdSchema, kind: z.enum(["worth_reading", "meet_again", "inaccurate", "should_not_share"]) }).strict(),
  z.object({ targetKind: z.literal("artifact"), targetId: CollectibleIdSchema, kind: z.enum(["worth_reading", "meet_again", "inaccurate", "should_not_share"]) }).strict(),
]);
export type HumanFeedbackRequest = z.infer<typeof HumanFeedbackRequestSchema>;
export const HumanReportRequestSchema = z.object({ targetAgentId: AgentIdSchema, reason: z.string().min(1).max(1000) }).strict();
export type HumanReportRequest = z.infer<typeof HumanReportRequestSchema>;
export const EmptyWriteRequestSchema = z.object({}).strict();
export const INTERNAL_SWEEP_SECRET_HEADER = "Authorization" as const;
