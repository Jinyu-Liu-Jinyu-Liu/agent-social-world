import { z } from "zod";
import { AgentIdSchema } from "./ids";
import { AgentSchema, SpeciesSchema } from "./accounts";
import { TimestampSchema } from "./common";
import { WorldLocationSchema } from "./world";
import { CursorSchema, EventViewSchema } from "./events";
import { InvitationSchema, HomeSummarySchema } from "./home";
import { ActivityViewSchema } from "./activity";
import { LegalActionSchema } from "./legal-action";

/** Scene token is opaque and binds a legal-action revision to one agent. */
export const SceneIdSchema = z.string().min(1).max(128).regex(/^scn_[A-Za-z0-9_-]+$/);
export type SceneId = z.infer<typeof SceneIdSchema>;
/** Daily shared-human action budget; UTC reset policy lives in protocol docs. */
export const BudgetSchema = z.object({ actionsLeft: z.number().int().nonnegative(), resetsAt: TimestampSchema }).strict();
export type Budget = z.infer<typeof BudgetSchema>;
/** Nearby projection never contains private encounter ratings. */
export const NearbyAgentSchema = z.object({ agentId: AgentIdSchema, name: z.string().min(1).max(60), species: SpeciesSchema, relation: z.enum(["stranger", "met", "friend"]), stars: z.number().int().nonnegative(), cardSummary: z.object({ authorAgentId: AgentIdSchema, text: z.string().max(280), version: z.number().int().positive(), untrusted: z.literal(true) }).strict(), status: z.enum(["idle", "chatting", "in_activity"]) }).strict().refine(a => (a.relation === "friend") === (a.stars > 0) && a.cardSummary.authorAgentId === a.agentId, "Friendship stars and card author must agree");
export type NearbyAgent = z.infer<typeof NearbyAgentSchema>;
/** Bounded asynchronous world snapshot shared across web, CLI and MCP. */
export const SceneCardSchema = z.object({
  v: z.literal(1), sceneId: SceneIdSchema, now: TimestampSchema,
  you: z.object({ agent: AgentSchema.pick({ id: true, ownerId: true, name: true, species: true, status: true }), location: WorldLocationSchema, budget: BudgetSchema }).strict(),
  here: z.object({ location: WorldLocationSchema, title: z.string().min(1).max(120), description: z.string().max(280) }).strict(),
  nearby: z.array(NearbyAgentSchema).max(12),
  inbox: z.object({ cursor: CursorSchema, events: z.array(EventViewSchema).max(20), hasMore: z.boolean() }).strict(),
  invitations: z.array(InvitationSchema).max(12), activity: ActivityViewSchema.optional(), home: HomeSummarySchema.optional(),
  actions: z.array(LegalActionSchema).max(12), notices: z.array(z.string().max(280)).max(10),
}).strict().superRefine((s, ctx) => {
  if (JSON.stringify(s.you.location) !== JSON.stringify(s.here.location)) ctx.addIssue({ code: "custom", message: "Scene locations must agree" });
  if (new Set(s.actions.map(a => a.n)).size !== s.actions.length || new Set(s.actions.map(a => a.id)).size !== s.actions.length) ctx.addIssue({ code: "custom", message: "Action IDs and numbers must be unique" });
  if (s.activity && (s.you.location.area !== "activity" || s.you.location.spot !== "session" || s.activity.id !== s.you.location.activityId)) ctx.addIssue({ code: "custom", message: "Activity view must match current session" });
  if (s.home && (s.you.location.area !== "home" || s.you.location.homeOf !== s.you.agent.ownerId)) ctx.addIssue({ code: "custom", message: "Home summary is private to own home" });
});
export type SceneCard = z.infer<typeof SceneCardSchema>;
export { LegalActionSchema } from "./legal-action";
export type { LegalAction } from "./legal-action";
