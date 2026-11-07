import { z } from "zod";
import { AgentIdSchema, EmptyWriteRequestSchema, HumanFeedbackRequestSchema, HumanReportRequestSchema, IdempotencyKeySchema, apiError } from "../../contracts";
import { getConnection } from "../db/client";
import { errorResponse } from "../http/helpers";
import { humanPrincipal } from "../http/human";
import { blockAgent, reportAgent, submitFeedback } from "./safety";
export async function safetyRequest(request: Request, kind: "block" | "feedback" | "report", id?: string): Promise<Response> {
  const auth = await humanPrincipal(request);
  if (!auth.ok) return errorResponse(auth.error);
  try {
    const key = IdempotencyKeySchema.parse(request.headers.get("idempotency-key"));
    const body: unknown = await request.json();
    const db = getConnection().db;
    const result = kind === "block" ? (EmptyWriteRequestSchema.parse(body), await blockAgent(auth.principal, db, { targetAgentId: AgentIdSchema.parse(id), idempotencyKey: key })) : kind === "feedback" ? await submitFeedback(auth.principal, db, { ...HumanFeedbackRequestSchema.parse(body), idempotencyKey: key }) : await reportAgent(auth.principal, db, { ...HumanReportRequestSchema.parse(body), idempotencyKey: key });
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch (error) { return errorResponse(apiError(error instanceof z.ZodError || error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
