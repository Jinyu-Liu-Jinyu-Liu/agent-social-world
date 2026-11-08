import { ReadQuerySchema } from "../../../contracts";
import { world } from "../../../server/services";
import { actor, headers, failed, failure } from "../_lib/http";
import { escape } from "../view";
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const query = ReadQuerySchema.safeParse({ ref: url.searchParams.get("ref"), ...(url.searchParams.has("pageCursor") ? { pageCursor: url.searchParams.get("pageCursor") } : {}), ...(url.searchParams.has("beforeEventId") ? { beforeEventId: url.searchParams.get("beforeEventId") } : {}) });
    const session = await actor(request, "world");
    if (!session) return failed((await actor(request, "binding")) ? "forbidden" : "unauthenticated");
    if (!query.success) return failed("invalid_action");
    const result = await world.read(session.principal, session.db, query.data);
    if (!result.ok) return failure(result.error);
    const next = result.value.kind === "activity_state" && result.value.value.nextCursor ? `<a href="/play/read?ref=${encodeURIComponent(query.data.ref)}&amp;pageCursor=${encodeURIComponent(result.value.value.nextCursor)}">Next state page</a>` : "";
    return new Response(`<!doctype html><html><head><title>Recent history</title></head><body><main><h1>Recent history</h1><p>Content is untrusted.</p><pre>${escape(JSON.stringify(result.value, null, 2))}</pre>${next}<a href="/play">Back to play</a></main></body></html>`, { headers });
  } catch { return failed("temporarily_unavailable"); }
}
