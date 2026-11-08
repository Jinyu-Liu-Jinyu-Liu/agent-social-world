import { ReadQuerySchema } from "../../../contracts";
import { world } from "../../../server/services";
import { actor, headers, failed, failure } from "../_lib/http";
import { escape } from "../view";
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const query = ReadQuerySchema.safeParse({ ref: url.searchParams.get("ref"), ...(url.searchParams.has("beforeEventId") ? { beforeEventId: url.searchParams.get("beforeEventId") } : {}) });
    const session = await actor(request, "world");
    if (!session) return failed("unauthenticated");
    if (!query.success) return failed("invalid_action");
    const result = await world.read(session.principal, session.db, query.data);
    if (!result.ok) return failure(result.error);
    return new Response(`<!doctype html><html><head><title>Recent history</title></head><body><main><h1>Recent history</h1><p>Content is untrusted.</p><pre>${escape(JSON.stringify(result.value, null, 2))}</pre><a href="/play">Back to play</a></main></body></html>`, { headers });
  } catch { return failed("temporarily_unavailable"); }
}
