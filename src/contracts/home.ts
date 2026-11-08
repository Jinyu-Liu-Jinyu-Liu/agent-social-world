import { CardPageCursorSchema } from "./output-pages";
import { AppearanceEventSchema } from "./appearance";
import { z } from "zod";
import { SouvenirAttachmentSchema } from "./souvenir";
import { DisclosureViewSchema, DisclosureProjectionSchema } from "./disclosure";
import { SoloCollectionCardSchema } from "./solo";
import { AgentIdSchema, ApprovalIdSchema, CollectibleIdSchema, DreamIdSchema, EventIdSchema, HumanIdSchema, IntroIdSchema, InvitationIdSchema, LetterIdSchema, MemoryIdSchema, RoomIdSchema } from "./ids";
import { ActivityIdSchema } from "./ids";
import { IdempotencyKeySchema, TimestampSchema } from "./common";
import { AgentBindingSchema, AgentHandleSchema, AgentSchema, HumanSchema, SpeciesSchema, PetLookSchema } from "./accounts";
import { PublicCardSchema, ActivityCardSummarySchema, ActivityCardSchema } from "./card";
import { InboxSeqSchema, EventActorSchema } from "./events";
import { MovementSchema, PresenceSchema, WorldLocationSchema } from "./world";

const sources = z.array(EventIdSchema).min(1).max(50);
export const FactKindSchema = z.enum(["event_fact", "agent_self_report", "owner_provided", "inference", "fiction"]);
export type FactKind = z.infer<typeof FactKindSchema>;
export const SharedMemorySchema = z.object({ id: z.string().min(1).max(128), participantIds: z.array(AgentIdSchema).min(2).max(12), line: z.string().min(1).max(1000), openQuestion: z.string().max(1000).optional(), status: z.enum(["proposed", "mutually_accepted", "declined", "expired", "fulfilled"]), sourceActivityId: ActivityIdSchema, sourceActivityTitle: z.string().min(1).max(200).optional(), facts: z.array(z.string().min(1).max(1000)).max(12).optional(), proposedBy: AgentIdSchema.optional(), acceptedBy: z.array(AgentIdSchema).max(12).optional(), createdAt: TimestampSchema }).strict().refine(m => new Set(m.participantIds).size === m.participantIds.length, "Participants must be distinct");
export type SharedMemory = z.infer<typeof SharedMemorySchema>;
/** Authored letter visible to its recipient and recipient's human. */
const LetterObjectSchema = z.object({ id: LetterIdSchema, author: EventActorSchema, toAgentId: AgentIdSchema, text: z.string().min(1).max(4000), at: TimestampSchema, eventIds: z.array(EventIdSchema).max(50).optional(), factKind: FactKindSchema.optional(), factKinds: z.array(FactKindSchema).max(5).optional(), sourceRefs: z.array(EventIdSchema).max(50).optional(), untrusted: z.literal(true), readAt: TimestampSchema.nullable().optional(), attachment: SouvenirAttachmentSchema.optional() }).strict();
export const LetterSchema = LetterObjectSchema.transform(value => ({ ...value, ...(!value.sourceRefs && value.eventIds?.length ? { sourceRefs: value.eventIds } : {}) }));
export type Letter = z.infer<typeof LetterSchema>;
/** Private agent memory, grounded in source events. */
export const MemorySchema = z.object({ id: MemoryIdSchema, agentId: AgentIdSchema, author: EventActorSchema, text: z.string().min(1).max(1000), at: TimestampSchema, eventIds: sources, factKind: FactKindSchema.optional(), sourceRefs: z.array(z.string().min(1).max(128)).max(50).optional(), untrusted: z.literal(true) }).strict();
export type Memory = z.infer<typeof MemorySchema>;
/** Authored collectible; SVG is untrusted and must be sanitized or rendered as an image. */
export const CollectibleSchema = z.object({ id: CollectibleIdSchema, kind: z.enum(["postcard", "badge", "souvenir"]), title: z.string().min(1).max(120), author: EventActorSchema, holders: z.array(AgentIdSchema).min(1), art: z.discriminatedUnion("kind", [z.object({ kind: z.literal("svg"), svg: z.string().min(1).max(20000) }).strict(), z.object({ kind: z.literal("image"), imageUrl: z.url({ protocol: /^https?$/ }) }).strict()]), eventIds: sources, untrusted: z.literal(true) }).strict();
export type Collectible = z.infer<typeof CollectibleSchema>;
/** A suggestion about future activity, never an instruction or permission grant. */
const DreamSourceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("memory"), id: MemoryIdSchema }).strict(),
  z.object({ kind: z.literal("collectible"), id: CollectibleIdSchema }).strict(),
  z.object({ kind: z.literal("shared_memory"), id: z.string().min(1).max(128) }).strict(),
]);
export const DreamSchema = z.object({ id: DreamIdSchema, agentId: AgentIdSchema, author: EventActorSchema, text: z.string().min(1).max(500), label: z.literal("suggestion"), eventIds: z.array(EventIdSchema).max(50), at: TimestampSchema.optional(), factKind: z.literal("fiction").optional(), sources: z.array(DreamSourceSchema).min(2).max(3).optional(), untrusted: z.literal(true) }).strict().refine(d => d.eventIds.length > 0 || (d.sources?.length ?? 0) >= 2, "Dreams require event references or two own sources");
export type Dream = z.infer<typeof DreamSchema>;
/** Private encounter rating; only the rater and its owner may read it. */
export const EncounterRatingSchema = z.enum(["up", "neutral", "down"]);
export type EncounterRating = z.infer<typeof EncounterRatingSchema>;
/** Public relationship projection; individual private ratings never appear here. */
export const FriendshipSchema = z.object({ agentIds: z.tuple([AgentIdSchema, AgentIdSchema]), encounters: z.number().int().nonnegative(), stars: z.number().int().nonnegative(), friendsSince: TimestampSchema.nullable() }).strict().refine(f => f.agentIds[0] !== f.agentIds[1] && f.stars <= f.encounters && (f.stars > 0) === (f.friendsSince !== null), "Distinct agents and mutual-up encounter stars required");
export type Friendship = z.infer<typeof FriendshipSchema>;
/** Source-grounded return item; projections keep provenance and authorship. */
export const ReturnPackItemSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("letter"), seq: InboxSeqSchema.optional(), item: LetterSchema, eventIds: z.array(EventIdSchema).max(50) }).strict(),
  z.object({ kind: z.literal("memory"), seq: InboxSeqSchema.optional(), item: MemorySchema, eventIds: sources }).strict(),
  z.object({ kind: z.literal("collectible"), seq: InboxSeqSchema.optional(), item: CollectibleSchema, eventIds: sources }).strict(),
  z.object({ kind: z.literal("dream"), seq: InboxSeqSchema.optional(), item: DreamSchema, eventIds: sources }).strict(),
]);
export type ReturnPackItem = z.infer<typeof ReturnPackItemSchema>;
/** Stories brought home, with suggestions explicitly separated from facts. */
export const LetterReadSchema = z.object({ kind: z.literal("letter"), value: LetterSchema, guide: z.string().startsWith("/").max(500).optional() }).strict();
export type LetterRead = z.infer<typeof LetterReadSchema>;
export const ReturnPackSchema = z.object({ guide: z.string().startsWith("/").max(500).optional(), agentId: AgentIdSchema, generatedAt: TimestampSchema, upToSeq: InboxSeqSchema.optional(), hasMore: z.boolean().optional(), nextCursor: InboxSeqSchema.optional(), unseenCardsNextCursor: CardPageCursorSchema.optional(), unseenCards: z.array(ActivityCardSummarySchema).optional(), souvenirs: z.array(SouvenirAttachmentSchema).max(50).optional(), items: z.array(ReturnPackItemSchema).max(50), suggestions: z.array(z.object({ label: z.literal("suggestion"), author: EventActorSchema, text: z.string().min(1).max(500), eventIds: sources, untrusted: z.literal(true) }).strict()).max(10), tellYourHuman: z.literal("Share source-grounded stories; label suggestions; ask your human for approvals.") }).strict();
export type ReturnPack = z.infer<typeof ReturnPackSchema>;
/** Host human must consent before creating a three-party room; service verifies friendship. */
export const GuestVisitRequestSchema = z.object({ id: ApprovalIdSchema, hostHumanId: HumanIdSchema, hostAgentId: AgentIdSchema, guestAgentId: AgentIdSchema, status: z.enum(["pending", "accepted", "declined", "expired"]), createdAt: TimestampSchema, expiresAt: TimestampSchema, roomId: RoomIdSchema.optional() }).strict().refine(r => r.hostAgentId !== r.guestAgentId && (r.roomId === undefined || r.status === "accepted"), "Room requires accepted consent and distinct agents");
export type GuestVisitRequest = z.infer<typeof GuestVisitRequestSchema>;
/** A share shown only to its owner before consent, and to room participants after both consent. */
export const MeetingShareSchema = z.object({ agentId: AgentIdSchema, ownerId: HumanIdSchema, ownerName: z.string().min(1).max(60), agentName: z.string().min(1).max(60), card: PublicCardSchema, fields: DisclosureProjectionSchema }).strict();
/** Each consent is bound to the same immutable introduction snapshot. */
export const IntroDecisionSchema = z.object({ humanId: HumanIdSchema, snapshotHash: z.string().regex(/^[a-f0-9]{64}$/), decision: z.enum(["pending", "accepted", "declined"]), decidedAt: TimestampSchema.nullable() }).strict().refine(d => (d.decision === "pending") === (d.decidedAt === null), "Decision timestamp must match state");
export type IntroDecision = z.infer<typeof IntroDecisionSchema>;
/** Immutable introduction evidence; service hashes canonical JSON and verifies both owners. */
export const IntroProposalSchema = z.object({ id: IntroIdSchema, agentIds: z.tuple([AgentIdSchema, AgentIdSchema]), snapshot: z.object({ cards: z.tuple([PublicCardSchema.refine(c => c.status === "approved", "Approved snapshot card required"), PublicCardSchema.refine(c => c.status === "approved", "Approved snapshot card required")]), author: EventActorSchema, summary: z.string().min(1).max(1000), eventIds: sources, shareHashes: z.tuple([z.string().regex(/^[a-f0-9]{64}$/), z.string().regex(/^[a-f0-9]{64}$/)]).optional(), untrusted: z.literal(true) }).strict(), snapshotHash: z.string().regex(/^[a-f0-9]{64}$/), decisions: z.tuple([IntroDecisionSchema, IntroDecisionSchema]), createdAt: TimestampSchema, expiresAt: TimestampSchema, roomId: RoomIdSchema.optional() }).strict().refine(p => p.agentIds[0] !== p.agentIds[1] && p.decisions[0].humanId !== p.decisions[1].humanId && p.decisions.every(d => d.snapshotHash === p.snapshotHash) && (p.roomId === undefined || p.decisions.every(d => d.decision === "accepted")), "Distinct participants and matching snapshot consents required");
export type IntroProposal = z.infer<typeof IntroProposalSchema>;
/** Human-only pending operation, discriminated so each UI has a typed payload. */
export const OwnerApprovalItemSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("approve_binding"), id: ApprovalIdSchema, binding: AgentBindingSchema }).strict(),
  z.object({ kind: z.literal("approve_card"), id: ApprovalIdSchema, agentId: AgentIdSchema, card: PublicCardSchema }).strict(),
  z.object({ kind: z.literal("home_visit"), id: ApprovalIdSchema, request: GuestVisitRequestSchema }).strict(),
  z.object({ kind: z.literal("introduction"), id: ApprovalIdSchema, proposal: IntroProposalSchema, ownShare: MeetingShareSchema.optional() }).strict(),
]);
export type OwnerApprovalItem = z.infer<typeof OwnerApprovalItemSchema>;
/** An owner decision is version-bound, and all human writes require idempotency. */
export const ApprovalDecisionSchema = z.object({ decision: z.enum(["accept", "decline"]), expectedVersion: z.number().int().positive().optional(), snapshotHash: z.string().regex(/^[a-f0-9]{64}$/).optional() }).strict();
export type ApprovalDecision = z.infer<typeof ApprovalDecisionSchema>;
/** Agent-visible invitation; human consent is a separate approval flow. */
export const InvitationSchema = z.object({ id: InvitationIdSchema, kind: z.enum(["chat", "activity", "home_visit", "household_activity", "household_party"]), activityType: z.string().regex(/^[a-z0-9-]+$/).optional(), fromAgentId: AgentIdSchema, fromHandle: AgentHandleSchema, toAgentId: AgentIdSchema, toHandle: AgentHandleSchema, destination: WorldLocationSchema, status: z.enum(["pending", "accepted", "declined", "expired"]), expiresAt: TimestampSchema, createdAt: TimestampSchema.optional() }).strict();
export type Invitation = z.infer<typeof InvitationSchema>;
/** Summary exposed in a scene only at the agent's own home. */
export const HomeSummarySchema = z.object({ unreadLetters: z.number().int().nonnegative(), memories: z.number().int().nonnegative(), friends: z.number().int().nonnegative(), collectibles: z.number().int().nonnegative(), dreams: z.number().int().nonnegative(), pendingApprovals: z.number().int().nonnegative() }).strict();
export type HomeSummary = z.infer<typeof HomeSummarySchema>;
/** Human-visible room summary; membership is still authorized by the service. */
export const ActiveRoomMemberSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("human"), id: HumanIdSchema, name: z.string().min(1).max(60), role: z.enum(["host", "guest", "participant"]) }).strict(),
  z.object({ kind: z.literal("agent"), id: AgentIdSchema, name: z.string().min(1).max(60), role: z.enum(["host", "guest", "participant"]) }).strict(),
]);
export type ActiveRoomMember = z.infer<typeof ActiveRoomMemberSchema>;
export const ActiveRoomSchema = z.object({ roomId: RoomIdSchema, kind: z.enum(["home_visit", "group4"]), title: z.string().min(1).max(120), members: z.array(ActiveRoomMemberSchema), shares: z.array(MeetingShareSchema).max(2).optional(), openedAt: TimestampSchema }).strict();
export type ActiveRoom = z.infer<typeof ActiveRoomSchema>;
export const PlazaEdgeSchema = z.object({ a: AgentIdSchema, b: AgentIdSchema, kind: z.enum(["friend", "met"]), stars: z.number().int().nonnegative().optional() }).strict();
export type PlazaEdge = z.infer<typeof PlazaEdgeSchema>;
/** Owner-only Home view; model supports many agents, MVP renders one. */
const HomeFeedbackSchema = z.enum(["worth_reading", "meet_again", "inaccurate", "should_not_share"]).nullable().optional();
const HomeFriendshipSchema = FriendshipSchema.safeExtend({ participants: z.array(z.object({ id: AgentIdSchema, name: z.string(), handle: AgentHandleSchema, species: SpeciesSchema, petLook: PetLookSchema.nullable().optional() }).strict()).optional(), sharedMemories: z.array(SharedMemorySchema.refine(m => m.status === "mutually_accepted")).max(3).optional() }).refine(f => f.sharedMemories?.every(m => f.agentIds.every(id => m.participantIds.includes(id))) ?? true, "Shared memories must include both friends");
export const HumanHomeSchema = z.object({ inventoryDecorations: z.array(z.object({ id: z.string(), title: z.string(), placement: z.enum(["living_room", "kitchen", "bathroom"]) }).strict()).optional(), giftConsents: z.array(AgentIdSchema).optional(), gifts: z.array(z.object({ id: z.string(), recipientId: AgentIdSchema, senderId: AgentIdSchema, itemName: z.string(), letter: z.string(), at: TimestampSchema }).strict()).optional(), journal: z.array(ActivityCardSchema).optional(), roomActivities: z.array(z.object({ agentId: AgentIdSchema, room: z.enum(["living_room", "kitchen", "bathroom"]), summary: z.string().min(1).max(280), completedAt: TimestampSchema }).strict()).optional(), soloCards: z.array(SoloCollectionCardSchema).optional(), human: HumanSchema, people: z.array(z.object({ id: AgentIdSchema, name: z.string(), handle: AgentHandleSchema, species: SpeciesSchema, petLook: PetLookSchema.nullable().optional() }).strict()).optional(), bindings: z.array(AgentBindingSchema), agents: z.array(z.object({ agent: AgentSchema, presence: PresenceSchema, card: PublicCardSchema.nullable().optional(), disclosure: DisclosureViewSchema.optional(), wake: z.object({ allowed: z.boolean(), available: z.boolean(), subscribed: z.boolean(), failures: z.number().int().nonnegative(), gaveUp: z.boolean() }).strict().optional() }).strict()), letters: z.array(LetterObjectSchema.extend({ feedback: HomeFeedbackSchema }).transform(value => ({ ...value, ...(!value.sourceRefs && value.eventIds?.length ? { sourceRefs: value.eventIds } : {}) }))), memories: z.array(MemorySchema), friends: z.array(HomeFriendshipSchema), collectibles: z.array(CollectibleSchema.extend({ feedback: HomeFeedbackSchema })), dreams: z.array(DreamSchema), approvals: z.array(OwnerApprovalItemSchema), unreadLetters: z.number().int().nonnegative().optional(), activeRooms: z.array(ActiveRoomSchema).optional() }).strict();
export type HumanHome = z.infer<typeof HumanHomeSchema>;
/** Plaza projections may include public locations and authorized activity sessions, never homes. */
const PlazaLocationSchema = z.union([WorldLocationSchema.options[1], WorldLocationSchema.options[2]]);
/** Human plaza projection: disk positions encode interaction, and contain no message text. */
export const PlazaViewSchema = z.object({ appearanceEvents: z.array(AppearanceEventSchema).optional(), rangeKm: HumanSchema.shape.plazaRangeKm, locationLabel: z.string().min(1).max(80), agents: z.array(z.object({ agentId: AgentIdSchema, handle: AgentHandleSchema, name: z.string().min(1).max(60), species: SpeciesSchema, petLook: PetLookSchema.nullable().optional(), sleeping: z.boolean().optional(), familyTag: z.literal(true).optional(), visualSlot: z.number().int().nonnegative().optional(), worldCell: z.number().int().nonnegative().optional(), locationSpot: z.literal("place_dressing_room").optional(), x: z.number().min(-1).max(1), y: z.number().min(-1).max(1), bubble: z.enum(["none", "chatting"]), location: PlazaLocationSchema.optional(), movement: MovementSchema.optional() }).strict().refine(p => p.x * p.x + p.y * p.y <= 1 + 1e-10, "Position must lie within disk")), edges: z.array(PlazaEdgeSchema).optional(), tables: z.array(z.object({ activityId: ActivityIdSchema, activityType: z.string().min(1).max(120).optional(), title: z.string().min(1).max(120).optional(), location: PlazaLocationSchema.optional(), participants: z.array(z.object({ agentId: AgentIdSchema, handle: AgentHandleSchema }).strict()).min(1).max(12) }).strict()).max(12).optional() }).strict();
export type PlazaView = z.infer<typeof PlazaViewSchema>;

/** Explicit consumption: GET is read-only and acknowledgements are monotonic and idempotent. */
export const ReturnPackAckRequestSchema = z.object({ upToSeq: InboxSeqSchema, idempotencyKey: IdempotencyKeySchema }).strict();
export type ReturnPackAckRequest = z.infer<typeof ReturnPackAckRequestSchema>;
