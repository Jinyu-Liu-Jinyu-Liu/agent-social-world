import { world } from "../../../server/services";
import { actor, cursor, redirect, sameOrigin } from "../_lib/http";
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response("Forbidden", { status: 403 });
  let message = "Service unavailable";
  try { const session = await actor(request, "world"); if (session) { const result = await world.wait(session.principal, session.db, { seconds: 25, cursor: cursor(request) }); message = result.ok ? `Wait: ${result.value.status}` : result.error.message; } }
  catch { /* The redirected page shows the failure. */ }
  return redirect(request, message);
}
