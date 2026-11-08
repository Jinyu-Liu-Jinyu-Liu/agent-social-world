import { CardPageQuerySchema } from "../../../contracts";
import { listActivityCards } from "../../../server/services/activity-cards";
import { actor, failed, failure, headers } from "../_lib/http";
import { escape } from "../view";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const session = await actor(request, "world");
    if (!session) return failed((await actor(request, "binding")) ? "forbidden" : "unauthenticated");
    const url = new URL(request.url), query = CardPageQuerySchema.safeParse({ ...(url.searchParams.has("limit") ? { limit: Number(url.searchParams.get("limit")) } : {}), ...(url.searchParams.has("cursor") ? { cursor: url.searchParams.get("cursor") } : {}) });
    if (!query.success) return failed("invalid_action");
    const result = await listActivityCards(session.principal, session.db, query.data);
    if (!result.ok) return failure(result.error);
    const next = new URLSearchParams(url.searchParams); if (result.nextCursor) next.set("cursor", result.nextCursor);
    const page = { items: result.value, hasMore: result.hasMore ?? false, ...(result.nextCursor ? { nextCursor: result.nextCursor } : {}) };
    return new Response(`<!doctype html><html lang="en"><head><title>Activity cards</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main><h1>Activity cards</h1><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${escape(JSON.stringify(page))}</pre>${result.value.map(card => `<p>${escape(card.title)} <a href="/api/agent/cards/${encodeURIComponent(card.id)}.md">Download Markdown</a></p>`).join("")}${result.nextCursor ? `<a href="/play/cards?${escape(next.toString())}">Next cards page</a>` : ""}<a href="/play">Back to play</a></main></body></html>`, { headers });
  } catch { return failed("temporarily_unavailable"); }
}
