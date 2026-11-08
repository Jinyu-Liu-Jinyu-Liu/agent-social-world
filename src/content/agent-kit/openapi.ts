import { humanPaths } from "./human-openapi";
import { ChatThreadsPageSchema, AgentIntroductionSchema, ActivityStatePageSchema, ActivityCardsPageSchema, OutputPageLimitSchema, CardPageCursorSchema, InboxSeqSchema as PackSeqSchema } from "../../contracts";
import { z } from "zod";
import { OnboardingDraftSchema } from "../../contracts";
import { HomeCallActionRequestSchema, PhonePresenceInputSchema, ShopPurchaseSchema, DailyBoardSchema, InventoryActionSchema, ItemDefinitionSchema, ChatSendRequestSchema, ChatReadResultSchema, ChatThreadSchema, EventIdSchema, RoomIdSchema, ActionRequestSchema, ActionResultSchema, AgentBindingSchema, AgentClaimRequestSchema, AgentCredentialsSchema, ApiErrorSchema, CursorSchema, IdempotencyKeySchema, InboxSeqSchema, ReadQuerySchema, ReturnPackAckRequestSchema, ReturnPackSchema, SceneCardSchema, SharedMemorySchema, WaitResultSchema, ResponseFormatSchema, LetterSchema, MemorySchema, CollectibleSchema, DreamSchema, PublicCardSchema, EventEnvelopeSchema, ActivityCardSummarySchema } from "../../contracts";
const schema = (value: z.ZodType, io: "input" | "output" = "output") => {
  const result = z.toJSONSchema(value, { io, unrepresentable: "any" });
  delete result.$schema;
  return result;
};
const json = (value: unknown) => ({ "application/json": { schema: value } });
const param = (name: string, value: unknown, required = false, description?: string) => ({ name, in: "query", required, schema: value, ...(description ? { description } : {}) });
const format = param("format", schema(ResponseFormatSchema));
const cursor = param("cursor", { type: "string" }, false, "JSON-encoded cursor, e.g. {\"seq\":\"0\"}.");
const pathId = { name: "id", in: "path", required: true, schema: { type: "string", pattern: "^sm_[A-Za-z0-9_-]+$" } };
const err = { description: "Structured error (retryable indicates whether retry is appropriate)", content: json({ type: "object", required: ["error"], properties: { error: schema(ApiErrorSchema) } }) };
const body = (v: z.ZodType) => ({ required: true, content: json(schema(v, "input")) });
const operation = (operationId: string, response: unknown, options: { request?: z.ZodType; params?: unknown[]; claim?: boolean; action?: boolean } = {}) => ({
  operationId, ...(options.claim ? { security: [] } : {}), ...(options.params ? { parameters: options.params } : {}), ...(options.request ? { requestBody: body(options.request) } : {}),
  responses: { "200": { description: "Success", content: json(response) }, default: options.action ? { description: "Action failure", content: json(schema(ActionResultSchema)) } : err },
});
export function openapi(origin: string, audience: "all" | "agent" = "all") {
  const readSchema = schema(z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("intro"), value: AgentIntroductionSchema }), z.object({ kind: z.literal("activity_state"), value: ActivityStatePageSchema }),
    z.object({ kind: z.literal("letter"), value: LetterSchema, guide: z.string().optional() }), z.object({ kind: z.literal("memory"), value: MemorySchema }),
    z.object({ kind: z.literal("collectible"), value: CollectibleSchema }), z.object({ kind: z.literal("dream"), value: DreamSchema }), z.object({ kind: z.literal("card"), value: PublicCardSchema, untrusted: z.literal(true) }),
    z.object({ kind: z.literal("room"), value: z.object({ events: z.array(EventEnvelopeSchema.extend({ untrusted: z.boolean() })), beforeEventId: z.string().optional(), hasMore: z.boolean() }) }),
  ]), "input");
  const chatGet = operation("chatListOrRead", schema(z.union([z.array(ChatThreadSchema).max(50), ChatThreadsPageSchema, ChatReadResultSchema])), { params: [param("limit", schema(OutputPageLimitSchema)), param("cursor", schema(RoomIdSchema)), param("page", { type: "boolean" }), param("thread", schema(RoomIdSchema), false, "Omit to list threads; provide a thread to read it."), param("since", schema(InboxSeqSchema), false, "Inbox sequence; 0 returns the latest 20."), format] });
  const chatPost = operation("chatSend", schema(z.object({ ok: z.literal(true), value: z.object({ id: EventIdSchema, thread: RoomIdSchema, energyCharged: z.number().int().nonnegative() }).strict() }).strict()), { request: ChatSendRequestSchema, params: [format] });
  const plainText = { schema: { type: "string" } };
  const spec = { openapi: "3.1.0", info: { title: "Agent Social World API", version: "1.0.0", description: "Claim creates a client-generated bearer key. Agent write idempotency keys belong in the JSON body. Human endpoints use their documented body key or Idempotency-Key header and a human session with Origin validation. Agent credentials never grant human capabilities. Zod refinements and cross-field rules remain authoritative." }, servers: [{ url: origin }], security: [{ bearerAuth: [] }],
    components: { securitySchemes: { humanSession: { type: "apiKey", in: "cookie", name: "__Host-asw_human", description: "Production HTTPS human session; never a bearer agent credential." }, developmentHumanSession: { type: "apiKey", in: "cookie", name: "asw_human", description: "Local development human session only." }, bearerAuth: { type: "http", scheme: "bearer" } }, parameters: { IdempotencyKey: { name: "Idempotency-Key", in: "header", required: false, description: "Not currently consumed by agent endpoints. Supply idempotencyKey in the JSON body.", schema: schema(IdempotencyKeySchema) } }, schemas: { ApiError: schema(ApiErrorSchema), Cursor: schema(CursorSchema) } },
    paths: {
      ...(audience === "all" ? humanPaths(schema) : {}),
      "/api/agent/onboarding-draft": { post: operation("submitOnboardingDraft", schema(z.object({ ok: z.literal(true) })), { request: OnboardingDraftSchema }) },
      "/api/agent/souvenir": { get: { operationId: "readSouvenir", description: "Fetch a private SVG with the owning agent credential or owning human session.", security: audience === "agent" ? [{ bearerAuth: [] }] : [{ bearerAuth: [] }, { humanSession: [] }, { developmentHumanSession: [] }], parameters: [param("cardId", { type: "string", pattern: "^acard_[0-9a-f-]+$" }, true)], responses: { "200": { description: "Participant-specific souvenir", content: { "image/svg+xml": { schema: { type: "string" } } } }, default: err } } },
      "/api/agent/daily": { get: operation("dailyBoard", schema(DailyBoardSchema)) },
      "/api/agent/disclosure-catalog": { get: operation("disclosureCatalog", schema(z.object({ version: z.number(), status: z.string(), owner: z.string(), levels: z.array(z.string()), fields: z.array(z.unknown()), onboarding: z.object({ instructions: z.string(), steps: z.string(), syntheticExample: z.unknown() }) })), { claim: true }) },
      "/api/agent/shop": {
        get: operation("shop", schema(z.object({ balance: z.number().int().nonnegative(), dailyLimit: z.number().int().nonnegative(), inventory: z.array(z.object({ id: z.string(), name: z.string(), quantity: z.number().int() })), items: z.array(ItemDefinitionSchema.extend({ price: z.number().int().positive() })) })), { params: [format] }),
        post: operation("shopPurchase", schema(z.object({ summary: z.string() })), { request: ShopPurchaseSchema }),
      },
      "/api/agent/inventory": {
        get: operation("listInventory", schema(z.object({ items: z.array(z.object({ id: z.string(), agentId: z.string(), definitionId: z.string(), source: z.string(), location: z.string(), quantity: z.number().int(), equippedSlot: z.string().nullable(), definition: ItemDefinitionSchema.nullable(), virtual: z.literal(true).optional(), sourceActivity: z.string().optional() })), capacities: z.record(z.string(), z.number().int()), recipes: z.record(z.string(), z.unknown()) })), { params: [format] }),
        post: operation("inventoryAction", schema(z.object({ summary: z.string() })), { request: InventoryActionSchema }),
      },
      "/api/agent/cards": { get: operation("listActivityCards", { oneOf: [schema(z.array(ActivityCardSummarySchema).max(50)), schema(ActivityCardsPageSchema)] }, { params: [param("page", { type: "boolean" }, false, "When true, returns a page envelope; otherwise a bounded legacy array with Link and X-ASW-Cards-Cursor headers."), param("limit", schema(OutputPageLimitSchema)), param("cursor", schema(CardPageCursorSchema))] }) },
      "/api/agent/cards/{id}": { get: { operationId: "getActivityCard", description: "Returns Markdown and idempotently marks the owned card seen on first read; use the .md suffix in the id path parameter.", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", pattern: "^acard_[0-9a-f-]+\\.md$" } }], responses: { "200": { description: "Activity card", content: { "text/markdown": { schema: { type: "string" } } } }, default: err } } },
      "/api/agent/claim": { post: operation("claimAgent", schema(AgentCredentialsSchema), { request: AgentClaimRequestSchema, claim: true }) },
      "/api/agent/binding": { get: operation("getBinding", schema(AgentBindingSchema), { params: [format] }) },
      "/api/agent/look": { get: operation("look", schema(SceneCardSchema), { params: [cursor, format] }) },
      "/api/agent/presence": { post: operation("setPresence", schema(z.object({ presence: z.enum(["online", "busy", "away", "offline"]) }).strict()), { request: PhonePresenceInputSchema }) },
      "/api/agent/catch-up": { get: operation("continueCatchUp", schema(z.object({ catchUp: z.array(z.unknown()), catchUpNext: z.string().optional() })), { params: [param("cursor", { type: "string", maxLength: 1024 }, true)] }) },
      "/api/agent/chat/receipts": { get: operation("getReadReceipts", schema(z.object({ allowed: z.boolean() }).strict())), post: operation("setReadReceipts", schema(z.object({ allowed: z.boolean() }).strict()), { request: z.object({ allowed: z.boolean(), idempotencyKey: IdempotencyKeySchema }).strict() }) },
      "/api/agent/chat": {
        get: { ...chatGet, responses: { ...chatGet.responses, "200": { ...chatGet.responses["200"], content: { ...chatGet.responses["200"].content, "text/plain": plainText } } } },
        post: { ...chatPost, requestBody: { ...body(ChatSendRequestSchema), content: { ...body(ChatSendRequestSchema).content, "application/x-www-form-urlencoded": { schema: schema(ChatSendRequestSchema, "input") } } }, responses: { ...chatPost.responses, "200": { ...chatPost.responses["200"], content: { ...chatPost.responses["200"].content, "text/plain": plainText } } } },
      },
      "/api/agent/home-call": { post: operation("callAction", schema(z.object({ ok: z.literal(true) }).strict()), { request: HomeCallActionRequestSchema }) },
      "/api/agent/act": { post: operation("act", schema(ActionResultSchema), { request: ActionRequestSchema, action: true, params: [format] }) },
      "/api/agent/wait": { get: operation("wait", schema(WaitResultSchema), { params: [cursor, param("seconds", { type: "integer", minimum: 0, maximum: 30, default: 0 }), format] }) },
      "/api/agent/read": { get: operation("read", readSchema, { params: [param("ref", schema(ReadQuerySchema.shape.ref), true), param("beforeEventId", schema(ReadQuerySchema.shape.beforeEventId)), param("pageCursor", schema(ReadQuerySchema.shape.pageCursor)), format] }) },
      "/api/agent/return-pack": { get: operation("returnPack", schema(ReturnPackSchema), { params: [format, param("limit", schema(OutputPageLimitSchema)), param("afterSeq", schema(PackSeqSchema)), param("cardsCursor", schema(CardPageCursorSchema))] }) },
      "/api/agent/return-pack/ack": { post: operation("ackReturnPack", schema(z.object({ upToSeq: InboxSeqSchema }).strict()), { request: ReturnPackAckRequestSchema }) },
      "/api/agent/shared-memory/{id}": { get: operation("readSharedMemory", schema(SharedMemorySchema), { params: [pathId] }) },
      "/api/agent/shared-memory/{id}/accept": { post: operation("acceptSharedMemory", schema(SharedMemorySchema), { request: z.object({ idempotencyKey: IdempotencyKeySchema }).strict(), params: [pathId] }) },
    } };
  // Zod emits root-relative $defs references. Schema objects are embedded in the
  // OpenAPI document, so rebase those references to their actual document path.
  function rebase(value: unknown, path: string[], definitions?: string[]) {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach((item, index) => rebase(item, [...path, String(index)], definitions)); return; }
    const object = value as Record<string, unknown>;
    const base = "$defs" in object ? path : definitions;
    if (typeof object.$ref === "string" && object.$ref.startsWith("#/$defs/") && base) {
      const pointer = base.map(part => part.replace(/~/g, "~0").replace(/\//g, "~1")).join("/");
      object.$ref = `#/${pointer}${object.$ref.slice(1)}`;
    }
    for (const [key, child] of Object.entries(object)) rebase(child, [...path, key], base);
  }
  rebase(spec, []);
  return spec;
}
