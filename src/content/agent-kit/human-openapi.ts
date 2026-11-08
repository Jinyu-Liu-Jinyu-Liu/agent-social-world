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
