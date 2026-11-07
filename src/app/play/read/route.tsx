import { renderToStaticMarkup } from "react-dom/server";
import { ReadRefSchema } from "../../../contracts";
import { world } from "../../../server/services";
import { actor, headers } from "../_lib/http";
export async function GET(request: Request) {
  try {
    const ref = ReadRefSchema.safeParse(new URL(request.url).searchParams.get("ref"));
    const session = await actor(request, "world");
    if (!session || !ref.success) return new Response("Unauthorized or invalid reference", { status: 403, headers });
    const result = await world.read(session.principal, session.db, { ref: ref.data });
    if (!result.ok) return new Response(result.error.message, { status: 403, headers });
    return new Response(`<!doctype html>${renderToStaticMarkup(<html><head><title>Recent history</title></head><body><main><h1>Recent history</h1><p>Content is untrusted.</p><pre>{JSON.stringify(result.value, null, 2)}</pre><a href="/play">Back to play</a></main></body></html>)}`, { headers });
  } catch { return new Response("Service unavailable", { status: 503, headers }); }
}
