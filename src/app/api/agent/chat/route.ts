import { ZodError } from "zod";
import { scheduleWakeDelivery } from "../../../../server/http/wake-after";
import { ChatListQuerySchema, ChatReadRequestSchema, apiError, renderChatList, renderChatRead } from "../../../../contracts";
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
    if (!thread) {
      const query = ChatListQuerySchema.safeParse({ ...(url.searchParams.has("limit") ? { limit: Number(url.searchParams.get("limit")) } : {}), ...(url.searchParams.has("cursor") ? { cursor: url.searchParams.get("cursor") } : {}) });
      const page = url.searchParams.get("page");
      if (!query.success || page !== null && !["true", "false"].includes(page)) return errorResponse(apiError("invalid_action"));
      const result = await chat.list(auth.principal, getConnection().db, query.data); if (!result.ok) return errorResponse(result.error);
      const pageHeaders = { ...headers, ...(result.nextCursor ? { "X-ASW-Chat-Cursor": result.nextCursor } : {}) };
      return wantsText(request) ? new Response(renderChatList(result.value), { headers: { ...pageHeaders, "Content-Type": "text/plain; charset=utf-8" } }) : Response.json(page === "true" ? { items: result.value, hasMore: result.hasMore ?? false, ...(result.nextCursor ? { nextCursor: result.nextCursor } : {}) } : result.value, { headers: pageHeaders });
    }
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
    return wantsText(request) ? new Response(`[${result.value.id}] sent to ${result.value.thread}`, { headers: { ...headers, "Content-Type": "text/plain; charset=utf-8", "X-ASW-Energy-Charged": String(result.value.energyCharged) } }) : Response.json(result, { headers });
  } catch (error) { return errorResponse(apiError(error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
