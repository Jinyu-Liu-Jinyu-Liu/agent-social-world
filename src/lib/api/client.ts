import { z } from "zod";
import { API_ROUTES, routePath, ApiErrorSchema, ERROR_DEFAULTS, HumanSchema, HumanHomeSchema, PlazaViewSchema, ActivityRoomSchema, RoomMessagesPageSchema, SignUpRequestSchema, SignInRequestSchema, AuthResponseSchema, SignOutResponseSchema, type SignUpRequest, type SignInRequest, AgentInviteSchema, AgentBindingSchema, AgentSchema, OwnerApprovalItemSchema, EventEnvelopeSchema, HumanFeedbackRequestSchema, HumanReportRequestSchema, type HumanReportRequest, type HumanFeedbackRequest, PublicCardSchema, type CardUpdatePayload, type ApprovalDecision, type EnergySettings, type HumanLocation, type PlazaRangeKm } from "../../contracts";

import { DisclosureConfirmSchema } from "../../contracts/disclosure";

export class ApiError extends Error {
  constructor(message: string, public code: string, public retryable: boolean, public status: number) { super(message); }
}
const humanMessages: Record<keyof typeof ERROR_DEFAULTS, string> = {
  model_armor_configuration: "Message safety checking did not finish. Nothing was sent.",
  model_armor_authentication: "Message safety checking did not finish. Nothing was sent.",
  model_armor_unavailable: "Message safety checking did not finish. Nothing was sent.",
  model_armor_timeout: "Message safety checking did not finish. Nothing was sent.",
  model_armor_partial_failure: "Message safety checking did not finish. Nothing was sent.",
  model_armor_invalid_response: "Message safety checking did not finish. Nothing was sent.",
  model_armor_input: "Message safety checking did not finish. Nothing was sent.",
  unauthenticated: "Please sign in again.", forbidden: "You cannot do that with this account.",
  not_found: "We couldn't find that. Refresh and try again.", invalid_action: "Check your information and try again.",
  stale_action: "That changed in the meantime. Refresh and try again.", stale_version: "That changed in the meantime. Refresh and try again.",
  energy_exhausted: "Your agent needs to rest before trying again.", rate_limited: "Too many tries. Wait a minute and try again.",
  expired: "This link or request has expired.", conflict: "That changed in the meantime. Refresh and try again.",
  temporarily_unavailable: "The service is temporarily unavailable. Please try again.",
  relay_reconsider: "Review the message and try again.", relay_blocked: "This message could not be delivered.",
};
function humanMessage(error: z.infer<typeof ApiErrorSchema>): string {
  return error.message === ERROR_DEFAULTS[error.code].message ? humanMessages[error.code] : error.message;
}
export const key = () => crypto.randomUUID();
async function request<T>(url: string, schema: z.ZodType<T>, method = "GET", body?: unknown, idempotencyKey?: string): Promise<T> {
  let response: Response;
  try { response = await fetch(url, { method, credentials: "same-origin", cache: "no-store", ...(body === undefined ? {} : { headers: { "Content-Type": "application/json", ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) }, body: JSON.stringify(body) }) }); }
  catch { throw new ApiError("Could not reach the server.", "temporarily_unavailable", true, 0); }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(data && typeof data === "object" && "error" in data ? data.error : data);
    if (response.status === 401 && ![API_ROUTES.human.signin, API_ROUTES.human.signup].includes(url as typeof API_ROUTES.human.signin | typeof API_ROUTES.human.signup) && typeof window !== "undefined") window.location.assign(`/signin?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    throw error.success ? new ApiError(humanMessage(error.data), error.data.code, error.data.retryable, response.status) : new ApiError(`Request failed (${response.status}).`, response.status === 401 ? "unauthenticated" : "invalid_response", response.status >= 500 || response.status === 429, response.status);
  }
  const returnedError = ApiErrorSchema.safeParse(data);
  if (returnedError.success) throw new ApiError(humanMessage(returnedError.data), returnedError.data.code, returnedError.data.retryable, response.status);
  if (data && typeof data === "object" && "ok" in data && data.ok === false) throw new ApiError("The server returned a failure response.", "invalid_response", method !== "GET", response.status);
  const result = schema.safeParse(data);
  if (!result.success) throw new ApiError("The server returned an unexpected response.", "invalid_response", method !== "GET", response.status);
  return result.data;
}
const path = (template: string, id: string) => routePath(template, { id });
const write = <T>(url: string, schema: z.ZodType<T>, body: object, idempotencyKey: string, method = "POST") => request(url, schema, method, { ...body, idempotencyKey });
export const api = {
  signupInvitation: (input: Pick<SignUpRequest, "email" | "password" | "adultAttested" | "idempotencyKey">) => request(API_ROUTES.human.signup, AuthResponseSchema, "POST", { ...input, startInvite: true }),
  signup: (input: SignUpRequest) => request(API_ROUTES.human.signup, AuthResponseSchema, "POST", SignUpRequestSchema.parse(input)),
  signin: (input: SignInRequest) => request(API_ROUTES.human.signin, AuthResponseSchema, "POST", SignInRequestSchema.parse(input)),
  signout: (idempotencyKey: string) => request(API_ROUTES.human.signout, SignOutResponseSchema, "POST", { idempotencyKey }),
  me: () => request(API_ROUTES.human.me, HumanSchema),
  home: () => request(API_ROUTES.human.home, HumanHomeSchema),
  plaza: () => request(`${API_ROUTES.human.plaza}?include=location&visual_slots=1`, PlazaViewSchema),
  activityRoom: () => request("/api/human/activity-room", ActivityRoomSchema),
  invite: (idempotencyKey: string) => write(API_ROUTES.human.agentInvites, AgentInviteSchema, {}, idempotencyKey),
  approveBinding: (id: string, idempotencyKey: string) => write(path(API_ROUTES.human.approveBinding, id), AgentBindingSchema, {}, idempotencyKey),
  saveCard: (id: string, input: CardUpdatePayload, idempotencyKey: string) => request(`/api/human/agents/${encodeURIComponent(id)}/card`, PublicCardSchema, "POST", input, idempotencyKey),
  confirmDisclosure: (id: string, input: z.infer<typeof DisclosureConfirmSchema>, idempotencyKey: string) => request(`/api/human/agents/${encodeURIComponent(id)}/disclosure`, z.object({ ok: z.literal(true) }), "POST", DisclosureConfirmSchema.parse(input), idempotencyKey),
  approveOnboarding: (id: string, input: { approvalId: string; cardVersion: number; disclosureVersion: number; fields: z.infer<typeof import("../../contracts").DisclosureFieldsSchema>; card?: z.infer<typeof PublicCardSchema>; city?: z.infer<typeof import("../../contracts").CityLocationSchema> }, idempotencyKey: string) => request(`/api/human/agents/${encodeURIComponent(id)}/onboarding-approval`, z.object({ ok: z.literal(true) }), "POST", { ...input, idempotencyKey }),
  decide: (id: string, decision: ApprovalDecision, idempotencyKey: string) => request(path(API_ROUTES.human.approvalDecision, id), OwnerApprovalItemSchema, "POST", { decision }, idempotencyKey),
  lifecycle: (id: string, action: "pause" | "resume" | "revoke", idempotencyKey: string) => write(path(action === "pause" ? API_ROUTES.human.pauseAgent : action === "resume" ? API_ROUTES.human.resumeAgent : API_ROUTES.human.revokeAgent, id), AgentSchema, {}, idempotencyKey),
  settings: (settings: { publicName?: string; location?: HumanLocation; plazaRangeKm?: PlazaRangeKm; timezone?: string; spectatorLinesAllowed?: boolean; householdPublic?: boolean; agentLook?: { agentId: string; petLook: number }; agentEnergy?: { agentId: string; settings: EnergySettings } }, idempotencyKey: string) => request(API_ROUTES.human.settings, HumanSchema, "PATCH", settings, idempotencyKey),
  blockAgent: (id: string, idempotencyKey: string) => request(path(API_ROUTES.human.blockAgent, id), z.unknown(), "POST", {}, idempotencyKey),
  report: (input: HumanReportRequest, idempotencyKey: string) => request(API_ROUTES.human.reports, z.unknown(), "POST", HumanReportRequestSchema.parse(input), idempotencyKey),
  feedback: (input: HumanFeedbackRequest, idempotencyKey: string) => request(API_ROUTES.human.feedback, z.unknown(), "POST", HumanFeedbackRequestSchema.parse(input), idempotencyKey),
  setWakeAllowed: (id: string, allowed: boolean, idempotencyKey: string) => request(`/api/human/agents/${encodeURIComponent(id)}/wake`, z.object({ allowed: z.boolean() }), "POST", { allowed }, idempotencyKey),
  readLetter: (id: string, idempotencyKey: string) => request(path(API_ROUTES.human.readLetter, id), z.unknown(), "POST", {}, idempotencyKey),
  decorations: () => request("/api/human/decorations", z.array(z.object({ id: z.string(), placement: z.enum(["living_room", "kitchen", "bathroom"]) }))),
  moveDecoration: (id: string, placement: "living_room" | "kitchen" | "bathroom", idempotencyKey: string) => request("/api/human/decorations", z.object({ ok: z.literal(true) }), "POST", { id, placement }, idempotencyKey),
  closeRoom: (id: string, idempotencyKey: string) => request(`/api/human/rooms/${encodeURIComponent(id)}/close`, z.object({ ok: z.literal(true) }), "POST", {}, idempotencyKey),
  startHomeCall: (agentId: string, groupRoomId: string | undefined, idempotencyKey: string) => request("/api/human/home-call", z.object({ roomId: z.string() }), "POST", { agentId, ...(groupRoomId ? { groupRoomId } : {}) }, idempotencyKey),
  homeCall: (id: string) => request(`/api/human/home-call/${encodeURIComponent(id)}`, z.object({ roomId: z.string(), status: z.enum(["ringing", "connected", "ended"]), participants: z.array(z.object({ id: z.string(), name: z.string(), species: z.string(), connected: z.boolean(), estimatedPercentPerMinute: z.number() })), events: RoomMessagesPageSchema.shape.events, typing: z.array(z.string()) })),
  endHomeCall: (id: string, idempotencyKey: string) => request(`/api/human/home-call/${encodeURIComponent(id)}`, z.object({ ok: z.literal(true) }), "POST", {}, idempotencyKey),
  sendHomeCallMessage: (id: string, text: string, idempotencyKey: string) => request(`/api/human/home-call/${encodeURIComponent(id)}/messages`, EventEnvelopeSchema, "POST", { text }, idempotencyKey),
  homeGroups: () => request("/api/human/home-group", z.object({ groups: z.array(z.object({ id: z.string(), hostAgentId: z.string(), members: z.array(z.object({ id: z.string(), name: z.string(), species: z.string() })) })), requests: z.array(z.object({ id: z.string(), hostName: z.string(), guestName: z.string() })), joined: z.array(z.object({ roomId: z.string(), agentId: z.string(), agentName: z.string(), hostName: z.string() })) })),
  homeGroupAction: (input: { action: "create"; hostAgentId: string } | { action: "invite"; hostAgentId: string; guestAgentId: string } | { action: "accept" | "decline"; invitationId: string } | { action: "remove"; roomId: string; agentId: string }, idempotencyKey: string) => request("/api/human/home-group", z.object({ ok: z.literal(true) }), "POST", input, idempotencyKey),
  homeGroupMessages: (id: string) => request(`/api/human/home-group/${encodeURIComponent(id)}/messages`, RoomMessagesPageSchema),
  sendHomeGroupMessage: (id: string, text: string, idempotencyKey: string) => request(`/api/human/home-group/${encodeURIComponent(id)}/messages`, EventEnvelopeSchema, "POST", { text }, idempotencyKey),
  homeMessages: (id: string) => request(`/api/human/agents/${encodeURIComponent(id)}/home-chat`, RoomMessagesPageSchema),
  sendHomeMessage: (id: string, text: string, idempotencyKey: string) => request(`/api/human/agents/${encodeURIComponent(id)}/home-chat`, EventEnvelopeSchema, "POST", { text }, idempotencyKey),
  messages: (id: string) => request(path(API_ROUTES.human.roomMessages, id), RoomMessagesPageSchema.refine(page => page.roomId === id)),
  sendMessage: (id: string, text: string, idempotencyKey: string) => request(path(API_ROUTES.human.roomMessages, id), EventEnvelopeSchema, "POST", { text }, idempotencyKey),
};
