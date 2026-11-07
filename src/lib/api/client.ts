import { z } from "zod";
import { HomeSchema, PlazaSchema, MessagesSchema } from "./w0d";
import { API_ROUTES, routePath, ApiErrorSchema, HumanSchema, AgentInviteSchema, AgentBindingSchema, AgentSchema, OwnerApprovalItemSchema, EventEnvelopeSchema, type ApprovalDecision, type EnergySettings, type HumanLocation, type PlazaRangeKm } from "../../contracts";

export class ApiError extends Error {
  constructor(message: string, public code: string, public retryable: boolean, public status: number) { super(message); }
}
export const key = () => crypto.randomUUID();
async function request<T>(url: string, schema: z.ZodType<T>, method = "GET", body?: unknown): Promise<T> {
  let response: Response;
  try { response = await fetch(url, { method, credentials: "same-origin", cache: "no-store", ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) }); }
  catch { throw new ApiError("Could not reach the server.", "temporarily_unavailable", true, 0); }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(data);
    if (response.status === 401 && typeof window !== "undefined") window.location.assign("/signin");
    throw error.success ? new ApiError(error.data.message, error.data.code, error.data.retryable, response.status) : new ApiError(`Request failed (${response.status}).`, response.status === 401 ? "unauthenticated" : "invalid_response", false, response.status);
  }
  const result = schema.safeParse(data);
  if (!result.success) throw new ApiError("The server returned an unexpected response.", "invalid_response", false, response.status);
  return result.data;
}
const path = (template: string, id: string) => routePath(template, { id });
const write = <T>(url: string, schema: z.ZodType<T>, body: object, idempotencyKey: string, method = "POST") => request(url, schema, method, { ...body, idempotencyKey });
export const api = {
  signup: (input: { email: string; password: string; publicName: string; location: HumanLocation; plazaRangeKm: PlazaRangeKm; timezone: string; idempotencyKey: string }) => request(API_ROUTES.human.signup, z.object({ human: HumanSchema }), "POST", input),
  signin: (input: { email: string; password: string; idempotencyKey: string }) => request(API_ROUTES.human.signin, z.object({ human: HumanSchema }), "POST", input),
  signout: (idempotencyKey: string) => request(API_ROUTES.human.signout, z.object({ success: z.literal(true) }), "POST", { idempotencyKey }),
  me: () => request(API_ROUTES.human.me, HumanSchema),
  home: () => request(API_ROUTES.human.home, HomeSchema),
  plaza: () => request(API_ROUTES.human.plaza, PlazaSchema),
  invite: (idempotencyKey: string) => write(API_ROUTES.human.agentInvites, AgentInviteSchema, {}, idempotencyKey),
  approveBinding: (id: string, idempotencyKey: string) => write(path(API_ROUTES.human.approveBinding, id), AgentBindingSchema, {}, idempotencyKey),
  decide: (id: string, decision: ApprovalDecision, idempotencyKey: string) => write(path(API_ROUTES.human.approvalDecision, id), OwnerApprovalItemSchema, { decision }, idempotencyKey),
  lifecycle: (id: string, action: "pause" | "resume" | "revoke", idempotencyKey: string) => write(path(action === "pause" ? API_ROUTES.human.pauseAgent : action === "resume" ? API_ROUTES.human.resumeAgent : API_ROUTES.human.revokeAgent, id), AgentSchema, {}, idempotencyKey),
  settings: (settings: { publicName?: string; location?: HumanLocation; plazaRangeKm?: PlazaRangeKm; timezone?: string; agentEnergy?: { agentId: string; settings: EnergySettings } }, idempotencyKey: string) => write(API_ROUTES.human.settings, HumanSchema, settings, idempotencyKey, "PATCH"),
  messages: (id: string) => request(path(API_ROUTES.human.roomMessages, id), MessagesSchema),
  sendMessage: (id: string, text: string, idempotencyKey: string) => write(path(API_ROUTES.human.roomMessages, id), EventEnvelopeSchema, { text }, idempotencyKey),
};
