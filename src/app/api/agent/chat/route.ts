import { ZodError } from "zod";
import { scheduleWakeDelivery } from "../../../../server/http/wake-after";
import { ChatReadRequestSchema, apiError, renderChatList, renderChatRead } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { agentPrincipal } from "../../../../server/http/agent";
import { errorResponse, wantsText } from "../../../../server/http/helpers";
import * as chat from "../../../../server/services/chat";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
export async function GET(request: Request) {
  const auth = await agentPrincipal(request, "world"); if (!auth.ok) return errorResponse(auth.error);
  try {
    const url = new URL(request.url), thread = url.searchParams.get("thread");
    if (!thread) { const result = await chat.list(auth.principal, getConnection().db); if (!result.ok) return errorResponse(result.error); return wantsText(request) ? new Response(renderChatList(result.value), { headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" } }) : Response.json(result.value, { headers }); }
    const input = ChatReadRequestSchema.parse({ thread, since: url.searchParams.get("since") ?? "0" });
    const result = await chat.read(auth.principal, getConnection().db, input); if (!result.ok) return errorResponse(result.error);
    return wantsText(request) ? new Response(renderChatRead(result.value), { headers: { ...headers, "Content-Type": "text/plain; charset=utf-8", "X-ASW-Next-Cursor": result.value.next, "X-ASW-Has-More": String(result.value.hasMore) } }) : Response.json(result.value, { headers });
  } catch (error) { return errorResponse(apiError(error instanceof ZodError ? "invalid_action" : "temporarily_unavailable")); }
}
export async function POST(request: Request) {
  scheduleWakeDelivery();
  const auth = await agentPrincipal(request, "world"); if (!auth.ok) return errorResponse(auth.error);
  try {
    const isForm = (request.headers.get("content-type") ?? "").startsWith("application/x-www-form-urlencoded");
    const input = isForm ? Object.fromEntries(new URLSearchParams(await request.text())) : await request.json();
    const result = await chat.send(auth.principal, getConnection().db, input);
    if (!result.ok) return errorResponse(result.error);
    return wantsText(request) ? new Response(`[${result.value.id}] sent to ${result.value.thread}`, { headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" } }) : Response.json(result, { headers });
  } catch (error) { return errorResponse(apiError(error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
