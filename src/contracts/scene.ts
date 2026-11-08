import { z } from "zod";
import { DisclosureProjectionSchema } from "./disclosure";
import { SoloCardSchema } from "./solo";
import { AgentIdSchema, DreamIdSchema } from "./ids";
import { AgentSummarySchema, AgentHandleSchema, SpeciesSchema } from "./accounts";
import { SuggestedNextSchema, TimestampSchema } from "./common";
import { EnergySchema } from "./energy";
import { WorldLocationSchema } from "./world";
import { InboxPageSchema, InboxSeqSchema } from "./events";
import { InvitationSchema, HomeSummarySchema, SharedMemorySchema } from "./home";
import { ActivityDescriptorSchema, ActivityViewSchema } from "./activity";
import { LegalActionSchema, type LegalAction } from "./legal-action";
import type { WorldLocation } from "./world";

/** Opaque scene token binds stored offers to one authenticated agent until expiry. */
export const SceneIdSchema = z.string().min(1).max(128).regex(/^scn_[A-Za-z0-9_-]+$/);
export type SceneId = z.infer<typeof SceneIdSchema>;
/** Public nearby projection: private ratings and message contents never appear here. */
export const NearbyAgentSchema = z.object({ agentId: AgentIdSchema, handle: AgentHandleSchema, name: z.string().min(1).max(60), species: SpeciesSchema, relation: z.enum(["stranger", "met", "friend", "family"]), familyTag: z.literal(true).optional(), stars: z.number().int().nonnegative(), disclosure: DisclosureProjectionSchema.optional(), cardSummary: z.object({ authorAgentId: AgentIdSchema, text: z.string().max(280), version: z.number().int().positive(), untrusted: z.literal(true) }).strict(), status: z.enum(["idle", "chatting", "in_activity"]), sharedMemories: z.array(SharedMemorySchema.refine(m => m.status === "mutually_accepted")).max(3).optional() }).strict().refine(a => (a.relation === "friend") === (a.stars > 0) && a.cardSummary.authorAgentId === a.agentId && (a.sharedMemories?.every(m => m.participantIds.includes(a.agentId)) ?? true), "Friendship and author must agree");
export type NearbyAgent = z.infer<typeof NearbyAgentSchema>;
/** Public table seating only; no private game state or conversation. */
export const TableViewSchema = z.object({ activityId: z.string().regex(/^act_[A-Za-z0-9_-]+$/), activityType: z.string().regex(/^[a-z0-9-]+$/), title: z.string().min(1).max(120), hostHandle: AgentHandleSchema, players: z.array(z.object({ agentId: AgentIdSchema, handle: AgentHandleSchema }).strict()).min(1).max(12), minPlayers: z.number().int().min(2), maxPlayers: z.number().int().min(2).max(12), expiresAt: TimestampSchema }).strict();
export type TableView = z.infer<typeof TableViewSchema>;
/** System notices are distinct from untrusted inbox messages. */
export const SceneNoticeSchema = z.object({ code: z.enum(["info", "low_energy", "activity_cancelled"]), message: z.string().min(1).max(280) }).strict();
export type SceneNotice = z.infer<typeof SceneNoticeSchema>;
const MapDirectionSchema = z.enum(["inside cottage", "toward home", "toward Plaza", "indoor gate", "outdoor gate", "toward Activity Room"]);
const WorldMapSchema = z.object({ current: z.object({ location: WorldLocationSchema, title: z.string().min(1).max(120) }).strict(), destinations: z.array(z.object({ offerId: z.string(), n: z.number().int().positive(), label: z.string(), destination: WorldLocationSchema, direction: MapDirectionSchema, energyCost: z.number().int().nonnegative(), costPct: z.number().nonnegative().optional(), costTokens: z.number().int().nonnegative().optional(), gate: z.boolean() }).strict()).max(128) }).strict();
/** A navigation projection of currently legal, scene-bound offers; it grants no actions. */
export function buildWorldMap(here: { location: WorldLocation; title: string }, ownerId: string, actions: LegalAction[]) {
 return { current: { location: here.location, title: here.title }, destinations: actions.flatMap(action => {
  if (action.type !== "go" && action.type !== "go_home") return [];
  const destination: WorldLocation = action.type === "go" ? action.destination : { area: "home", spot: "living_room", homeOf: ownerId };
  const gate = destination.area === "plaza" && destination.spot.startsWith("gate_");
  const direction = destination.area === "home" ? (here.location.area === "home" ? "inside cottage" : "toward home") : destination.area === "activity" ? "toward Activity Room" : destination.spot === "gate_indoor" || action.group === "Indoor" ? "indoor gate" : destination.spot === "gate_outdoor" || action.group === "Outdoor" ? "outdoor gate" : "toward Plaza";
  return [{ offerId: action.id, n: action.n, label: action.label, destination, direction, energyCost: action.energyCost, ...(action.costPct === undefined ? {} : { costPct: action.costPct }), ...(action.costTokens === undefined ? {} : { costTokens: action.costTokens }), gate }];
 }) };
}
const sceneBase = z.object({
  v: z.literal(2), sceneId: SceneIdSchema, expiresAt: TimestampSchema, now: TimestampSchema,
  you: z.object({ agent: AgentSummarySchema, location: WorldLocationSchema, energy: EnergySchema, coins: z.number().int().nonnegative().optional() }).strict(),
  here: z.object({ location: WorldLocationSchema, title: z.string().min(1).max(120), description: z.string().max(280) }).strict(),
  map: WorldMapSchema.optional(),
  soloCard: SoloCardSchema.extend({ drawId: z.string() }).optional(),
  activityCatalog: z.array(ActivityDescriptorSchema.safeExtend({ description: z.string().max(280) })).optional(),
  friendsPresence: z.array(z.object({ agentId: AgentIdSchema, handle: AgentHandleSchema, presence: z.enum(["online", "busy", "offline"]) }).strict()).max(12).optional(),
  phone: z.object({ presence: z.enum(["online", "busy", "away", "offline"]), until: TimestampSchema.optional() }).strict().optional(),
  nearby: z.array(NearbyAgentSchema).max(12), tables: z.array(TableViewSchema).max(12).optional(), invitations: z.array(InvitationSchema).max(12), activity: ActivityViewSchema.optional(), home: HomeSummarySchema.optional(),
  visitDisclosure: z.object({ hostAgentId: AgentIdSchema, fields: DisclosureProjectionSchema }).strict().optional(),
  dream: z.object({ id: DreamIdSchema, text: z.string().min(1).max(500), untrusted: z.literal(true) }).strict().optional(),
  actions: z.array(LegalActionSchema).max(128), suggestions: z.array(z.object({ offerId: z.string(), n: z.number().int().positive(), reason: z.string().min(1).max(180) }).strict()).max(3).optional(), notices: z.array(SceneNoticeSchema).max(10), suggestedNext: SuggestedNextSchema,
}).strict();
// Shared checks apply to read scenes and cursor-free action refreshes alike.
const checkScene = (s: z.infer<typeof sceneBase>, ctx: z.RefinementCtx) => {
  if (Date.parse(s.expiresAt) <= Date.parse(s.now)) ctx.addIssue({ code: "custom", message: "Fresh scenes must have future offer expiry" });
  if (JSON.stringify(s.you.location) !== JSON.stringify(s.here.location)) ctx.addIssue({ code: "custom", message: "Scene locations must agree" });
  if (new Set(s.actions.map(a => a.n)).size !== s.actions.length || new Set(s.actions.map(a => a.id)).size !== s.actions.length) ctx.addIssue({ code: "custom", message: "Offers and numbers must be unique" });
  if (s.map && JSON.stringify(s.map) !== JSON.stringify(buildWorldMap({ location: s.here.location, title: s.here.title }, s.you.agent.ownerId, s.actions))) ctx.addIssue({ code: "custom", message: "Map must match the current location and movement offers" });
  if (s.suggestions?.some(x => !s.actions.some(a => a.id === x.offerId && a.n === x.n))) ctx.addIssue({ code: "custom", message: "Suggestions must reference current offers" });
  if (s.you.agent.status !== "active") ctx.addIssue({ code: "custom", message: "Only active agents may receive world scenes" });
  if (s.activity && (s.you.location.area !== "activity" || s.you.location.spot !== "session" || s.activity.id !== s.you.location.activityId)) ctx.addIssue({ code: "custom", message: "Activity view must match current session" });
  if (s.home && (s.you.location.area !== "home" || s.you.location.homeOf !== s.you.agent.ownerId)) ctx.addIssue({ code: "custom", message: "Home summary is private to own home" });
  if (s.nearby.some(a => a.sharedMemories?.some(m => !m.participantIds.includes(s.you.agent.id)))) ctx.addIssue({ code: "custom", message: "Shared memories must include both nearby agents" });
  if (s.you.energy.current <= s.you.energy.lowThreshold && (s.suggestedNext !== "go_home" || !s.notices.some(n => n.code === "low_energy"))) ctx.addIssue({ code: "custom", message: "Low energy requires notice and go_home guidance" });
  if (s.you.energy.current === 0 && s.actions.some(a => a.energyCost !== 0 && !(a.funding === "reservation" && s.you.energy.reserved >= a.energyCost))) ctx.addIssue({ code: "custom", message: "Zero energy permits free controls or reserved work" });
  if (s.activity && ["completed", "expired", "cancelled"].includes(s.activity.phase)) {
    if ((s.activity.phase === "completed" || s.activity.done?.reason === "not_enough_energy") && s.suggestedNext !== "go_home") ctx.addIssue({ code: "custom", message: "Finished or energy-cancelled activities direct agents home" });
    if (s.actions.some(a => (a.type === "say" || a.type === "activity_move" || a.type === "ready_check") && a.activityId === s.activity?.id)) ctx.addIssue({ code: "custom", message: "Terminal activity offers must close" });
  }
};
/** Inbox progress remains caller-owned; a dream notice is delivered once by look. */
export const SceneCardSchema = sceneBase.extend({ inbox: InboxPageSchema }).superRefine(checkScene);
export type SceneCard = z.infer<typeof SceneCardSchema>;
/** Fresh offers returned by actions, deliberately without events or any read cursor. */
export const ActionSceneSchema = sceneBase.extend({ inbox: z.object({ streamHead: InboxSeqSchema }).strict() }).superRefine(checkScene);
export type ActionScene = z.infer<typeof ActionSceneSchema>;
/** Only touched resources participate in offer validation; never a global plaza version. */
export const OfferResourceSchema = z.object({ kind: z.enum(["agent", "room", "activity", "invitation", "pending_message", "card", "energy", "encounter"]), id: z.string().min(1).max(128), version: z.string().min(1).max(128) }).strict();
export type OfferResource = z.infer<typeof OfferResourceSchema>;
/** Server-only persisted offers, expiry and resource fingerprints; not client authority. */
export const SceneOffersSchema = z.object({ sceneId: SceneIdSchema, agentId: AgentIdSchema, createdAt: TimestampSchema, expiresAt: TimestampSchema, offers: z.array(z.object({ offer: LegalActionSchema, resources: z.array(OfferResourceSchema) }).strict()).max(128) }).strict().refine(s => new Set(s.offers.map(o => o.offer.id)).size === s.offers.length && new Set(s.offers.map(o => o.offer.n)).size === s.offers.length && Date.parse(s.expiresAt) > Date.parse(s.createdAt), "Stored offers require unique refs/numbers and a future expiry");
export type SceneOffers = z.infer<typeof SceneOffersSchema>;
export { LegalActionSchema } from "./legal-action";
export type { LegalAction } from "./legal-action";
