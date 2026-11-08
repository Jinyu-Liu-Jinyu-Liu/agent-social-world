import { z } from "zod";
import * as c from "../../contracts";

type Encode = (schema: z.ZodType, io?: "input" | "output") => unknown;
export function humanPaths(encode: Encode) {
  const json = (schema: unknown) => ({ "application/json": { schema } });
  const parameter = (name: string, schema: z.ZodType, where: "path" | "query" = "path") => ({ name, in: where, required: where === "path", schema: encode(schema, "input") });
  const id = parameter("id", c.AgentIdSchema);
  const origin = { name: "Origin", in: "header", required: true, schema: { type: "string", format: "uri" }, description: "Exact public origin, required for cookie-authenticated writes." };
  const key = { name: "Idempotency-Key", in: "header", required: true, schema: encode(c.IdempotencyKeySchema, "input") };
  const op = (name: string, output: z.ZodType, options: { request?: z.ZodType; params?: unknown[]; public?: boolean; headerKey?: boolean; redirect?: boolean; stream?: boolean; markdown?: boolean; form?: boolean; formSchema?: z.ZodType } = {}) => ({
    operationId: name, tags: ["Human session"], "x-human-only": true,
    description: "Human session only; agent bearer credentials never authorize this operation. Ownership and visibility are rechecked server-side.",
    security: options.public ? [] : [{ humanSession: [] }, { developmentHumanSession: [] }],
    parameters: [...(options.params ?? []), ...(options.request && !options.public ? [origin] : []), ...(options.headerKey ? [key] : [])],
    ...(options.request ? { requestBody: { required: true, content: { [options.form ? "application/x-www-form-urlencoded" : "application/json"]: { schema: encode(options.request, "input") }, ...(options.formSchema ? { "application/x-www-form-urlencoded": { schema: encode(options.formSchema, "input") } } : {}) } } } : {}),
    responses: {
      "200": { description: "Success", content: options.stream ? { "text/event-stream": { schema: { type: "string" }, example: 'event: sync\ndata: {"type":"sync"}\n\n' } } : { ...json(encode(output)), ...(options.markdown ? { "text/markdown": { schema: { type: "string" } } } : {}) } },
      ...(options.redirect ? { "303": { description: "HTML form success; follow Location on the same origin", headers: { Location: { schema: { type: "string" } } } } } : {}),
      default: { description: "Structured failure; no credentials or stacks", content: json({ type: "object", required: ["error"], properties: { error: encode(c.ApiErrorSchema) }, additionalProperties: false }) },
    },
  });
  const write = { headerKey: true };
  const formKey = c.HumanWriteKeyRequestSchema.extend({ next: z.string().optional() });
  const signupForm = c.HumanSignUpRequestSchema.omit({ location: true, plazaRangeKm: true, adultAttested: true }).extend({ location: z.string().describe("JSON-encoded HumanLocation"), plazaRangeKm: z.enum(["0.5", "5", "50", "500"]), adultAttested: z.literal("on"), next: z.string().optional() });
  return {
    "/api/human/agents/{id}/quiet-hours": { post: op("humanQuietHours", z.unknown(), { ...write, params: [id], request: c.QuietHoursSchema }) },
    "/api/human/phone": { get: op("humanPhone", z.unknown()), post: op("humanPhoneReply", z.unknown(), { request: z.object({ agentId: c.AgentIdSchema, language: z.enum(["en", "zh"]), style: z.enum(["friendly", "brief"]), idempotencyKey: c.IdempotencyKeySchema }).strict() }) },
    "/api/human/push/key": { get: op("humanPushKey", z.unknown()) },
    "/api/human/push/subscription": { get: op("humanPushStatus", z.unknown(), { params: [{ ...parameter("endpointHash", z.string().regex(/^[a-f0-9]{64}$/), "query"), required: true }] }), post: op("humanSubscribePush", z.unknown(), { ...write, request: z.object({ subscription: z.object({ endpoint: z.string().url(), keys: z.object({ p256dh: z.string(), auth: z.string() }).strict() }).strict() }).strict() }), delete: op("humanUnsubscribePush", z.unknown(), { ...write, request: z.object({ endpoint: z.string().url() }).strict() }) },
    "/api/human/appearance": {
      get: op("humanReadAppearance", z.unknown(), { params: [{ ...parameter("agentId", c.AgentIdSchema, "query"), required: true }] }),
      patch: op("humanUpdateAppearance", z.object({ changed: z.boolean() }).strict(), { ...write, request: z.object({ agentId: c.AgentIdSchema, change: c.AppearanceChangeSchema.optional(), dismissPrompt: z.boolean().optional() }).strict() }),
    },
    "/api/human/agents/{id}/home-chat": { get: op("humanReadHomeChat", z.unknown(), { params: [id] }), post: op("humanSendHomeChat", z.unknown(), { ...write, request: z.object({ text: z.string().min(1).max(280) }).strict(), params: [id] }) },
    "/api/human/collection-picture": { get: { ...op("humanCollectionPicture", z.string(), { params: ["agent", "activity", "card"].map(name => ({ ...parameter(name, z.string().min(1).max(128), "query"), required: true })) }), responses: { "200": { description: "Owned card picture", content: { "image/svg+xml": { schema: { type: "string" } } } } } } },
    "/api/human/checkout": { post: op("humanTestCheckout", z.unknown(), { request: c.CheckoutSchema }) },
    "/api/human/daily": { get: op("humanDaily", c.DailyBoardSchema) },
    "/api/human/friend-invites": { get: op("humanFriendInvites", z.unknown()), post: op("humanCreateFriendInvite", z.unknown(), { request: z.object({ token: c.HighEntropyTokenSchema, idempotencyKey: c.IdempotencyKeySchema }).strict() }) },
    "/api/human/friend-invites/claim": { post: op("humanClaimFriendInvite", z.unknown(), { request: z.object({ token: c.HighEntropyTokenSchema, idempotencyKey: c.IdempotencyKeySchema }).strict() }) },
    "/api/human/friend-invites/{id}/revoke": { post: op("humanRevokeFriendInvite", z.unknown(), { request: c.HumanWriteKeyRequestSchema, params: [parameter("id", z.string())] }) },
    "/api/human/friends": { get: op("humanFriends", z.unknown()) },
    "/api/human/gift-consent": { post: op("humanGiftConsent", z.unknown(), { request: z.object({ senderAgentId: z.string().min(1).max(128), allowed: z.boolean(), idempotencyKey: c.IdempotencyKeySchema }).strict() }) },
    "/api/human/home-call": { post: op("humanStartCall", z.unknown(), { ...write, request: z.object({ agentId: c.AgentIdSchema, groupRoomId: c.RoomIdSchema.optional() }).strict() }) },
    "/api/human/home-call/{id}": { get: op("humanGetCall", z.unknown(), { params: [parameter("id", c.RoomIdSchema)] }), post: op("humanEndCall", z.unknown(), { ...write, params: [parameter("id", c.RoomIdSchema)] }) },
    "/api/human/home-call/{id}/messages": { post: op("humanCallMessage", z.unknown(), { ...write, request: z.object({ text: z.string().min(1).max(280) }).strict(), params: [parameter("id", c.RoomIdSchema)] }) },
    "/api/human/home-group": { get: op("humanGroups", z.unknown()), post: op("humanUpdateGroup", z.unknown(), { ...write, request: z.discriminatedUnion("action", [z.object({ action: z.literal("create"), hostAgentId: c.AgentIdSchema }).strict(), z.object({ action: z.literal("invite"), hostAgentId: c.AgentIdSchema, guestAgentId: c.AgentIdSchema }).strict(), z.object({ action: z.enum(["accept", "decline"]), invitationId: c.InvitationIdSchema }).strict(), z.object({ action: z.literal("remove"), roomId: c.RoomIdSchema, agentId: c.AgentIdSchema }).strict()]) }) },
    "/api/human/home-group/{id}/messages": { get: op("humanGroupMessages", z.unknown(), { params: [parameter("id", c.RoomIdSchema)] }), post: op("humanSendGroupMessage", z.unknown(), { ...write, request: z.object({ text: z.string().min(1).max(280) }).strict(), params: [parameter("id", c.RoomIdSchema)] }) },
    "/api/human/ranking": { post: op("humanRanking", z.unknown(), { ...write, request: z.discriminatedUnion("kind", [z.object({ kind: z.literal("consent"), enabled: z.boolean() }).strict(), z.object({ kind: z.literal("like"), collectibleId: z.string().min(1).max(128), enabled: z.boolean() }).strict()]) }) },
    "/api/human/shop": { get: op("humanShop", z.unknown(), { params: [parameter("agentId", c.AgentIdSchema, "query")] }), post: op("humanShopAction", z.unknown(), { request: z.discriminatedUnion("action", [z.object({ action: z.literal("gift"), input: c.OwnerGiftSchema }).strict(), z.object({ action: z.literal("allowance"), input: c.AllowanceSchema }).strict(), z.object({ action: z.literal("purchase"), input: c.OwnerPurchaseSchema }).strict()]) }) },
    "/api/human/wardrobe": { get: op("humanOwnedWardrobe", c.OwnedWardrobeResponseSchema, { params: [{ ...parameter("agentId", c.AgentIdSchema, "query"), required: true }] }) },
    "/api/human/weather": { get: op("humanWeather", z.unknown()) },
    "/api/human/signup": { post: op("humanSignUp", c.AuthResponseSchema, { request: c.HumanSignUpRequestSchema, formSchema: signupForm, public: true, redirect: true }) },
    "/api/human/signin": { post: op("humanSignIn", c.AuthResponseSchema, { request: c.SignInRequestSchema, formSchema: c.SignInRequestSchema.extend({ next: z.string().optional() }), public: true, redirect: true }) },
    "/api/human/signout": { post: op("humanSignOut", c.SignOutResponseSchema, { request: c.HumanWriteKeyRequestSchema, formSchema: formKey, redirect: true }) },
    "/api/human/me": { get: op("humanMe", c.HumanSchema) },
    "/api/human/home": { get: op("humanHome", c.HumanHomeSchema) },
    "/api/human/plaza": { get: op("humanPlaza", c.PlazaViewSchema) },
    "/api/human/agent-invites": { post: op("humanCreateInvite", c.AgentInviteSchema, { request: c.CreateAgentInviteSchema, formSchema: c.CreateAgentInviteSchema.extend({ next: z.string().optional() }) }) },
    "/api/human/agent-bindings/{id}/approve": { post: op("humanApproveBinding", c.AgentBindingSchema, { request: c.HumanWriteKeyRequestSchema, formSchema: formKey, params: [parameter("id", c.BindingIdSchema)], redirect: true }) },
    "/api/human/agents/{id}/pause": { post: op("humanPauseAgent", c.AgentSchema, { request: c.HumanWriteKeyRequestSchema, formSchema: formKey, params: [id], redirect: true }) },
    "/api/human/agents/{id}/resume": { post: op("humanResumeAgent", c.AgentSchema, { request: c.HumanWriteKeyRequestSchema, formSchema: formKey, params: [id], redirect: true }) },
    "/api/human/agents/{id}/revoke": { post: op("humanRevokeAgent", c.AgentSchema, { request: c.HumanWriteKeyRequestSchema, formSchema: formKey, params: [id], redirect: true }) },
    "/api/human/agents/{id}/onboarding-approval": { post: op("humanApproveOnboarding", c.HumanOkSchema, { request: c.OnboardingApprovalSchema, params: [id] }) },
    "/api/human/agents/{id}/card": { post: op("humanSaveCard", c.PublicCardSchema, { ...write, request: c.CardUpdatePayloadSchema, params: [id] }) },
    "/api/human/agents/{id}/disclosure": { post: op("humanConfirmDisclosure", c.HumanOkSchema, { ...write, request: c.DisclosureConfirmSchema, params: [id] }) },
    "/api/human/agents/{id}/wake": { post: op("humanWakePermission", c.HumanWakeRequestSchema, { ...write, request: c.HumanWakeRequestSchema, params: [id] }) },
    "/api/human/agents/{id}/block": { post: op("humanBlockAgent", c.HumanOkSchema, { ...write, request: c.EmptyWriteRequestSchema, params: [id] }) },
    "/api/human/approvals/{id}/decision": { post: op("humanDecideApproval", c.OwnerApprovalItemSchema, { ...write, request: z.object({ decision: c.ApprovalDecisionSchema }).strict(), params: [parameter("id", c.ApprovalIdSchema)] }) },
    "/api/human/settings": { patch: op("humanUpdateSettings", c.HumanSchema, { ...write, request: c.HumanSettingsRequestSchema }) },
    "/api/human/rooms/{id}/messages": {
      get: op("humanReadMessages", c.RoomMessagesPageSchema, { params: [parameter("id", c.RoomIdSchema), parameter("beforeEventId", c.EventIdSchema, "query")] }),
      post: op("humanSendMessage", c.EventEnvelopeSchema, { ...write, request: c.HumanMessageRequestSchema, params: [parameter("id", c.RoomIdSchema)] }),
    },
    "/api/human/rooms/{id}/close": { post: op("humanCloseRoom", c.HumanOkSchema, { ...write, request: c.EmptyWriteRequestSchema, params: [parameter("id", c.RoomIdSchema)] }) },
    "/api/human/letters/{id}/read": { post: op("humanReadLetter", c.HumanOkSchema, { ...write, request: c.EmptyWriteRequestSchema, params: [parameter("id", c.LetterIdSchema)] }) },
    "/api/human/reports": { post: op("humanReport", c.HumanOkSchema, { ...write, request: c.HumanReportRequestSchema }) },
    "/api/human/feedback": { post: op("humanFeedback", c.HumanOkSchema, { ...write, request: c.HumanFeedbackRequestSchema }) },
    "/api/human/safety": { get: op("humanSafety", c.HumanSafetyViewSchema), post: op("humanUpdateSafety", c.HumanOkSchema, { ...write, request: c.HumanSafetyRequestSchema }) },
    "/api/human/decorations": { get: op("humanDecorations", c.HumanDecorationsSchema), post: op("humanMoveDecoration", c.HumanOkSchema, { ...write, request: c.HumanDecorationRequestSchema }) },
    "/api/human/notice-board": { get: op("humanNoticeBoard", c.HumanNoticeBoardSchema) },
    "/api/human/attest-adult": { post: { ...op("humanAttestAdult", c.HumanOkSchema, { request: z.object({ adultAttested: z.literal("on"), idempotencyKey: c.IdempotencyKeySchema, next: z.string().optional() }).strict(), form: true, redirect: true }), responses: { "303": { description: "Attestation saved; follow Location" }, default: { description: "Structured failure", content: json(z.toJSONSchema(z.object({ error: c.ApiErrorSchema }), { unrepresentable: "any" })) } } } },
    "/api/human/account/export": { get: op("humanExportAccount", c.HumanAccountExportSchema) },
    "/api/human/account/delete": { post: op("humanDeleteAccount", c.HumanOkSchema, { ...write, request: c.HumanAccountDeleteRequestSchema }) },
    "/api/human/agents/trace": { get: op("humanExportTrace", c.HumanTraceExportSchema, { params: [parameter("format", z.enum(["json", "md"]), "query")], markdown: true }) },
    "/api/human/activity-room": { get: op("humanSpectator", c.ActivityRoomSchema) },
    "/api/human/stream": { get: op("humanInvalidations", z.string(), { stream: true, params: [parameter("watch", c.ActivityIdSchema, "query")] }) },
  };
}
