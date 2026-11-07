import { world } from "../../../server/services";
import { actor, cursor, redirect, validFormOrigin } from "../_lib/http";
export const maxDuration = 60;
export async function POST(request: Request) {
  if (!validFormOrigin(request, await request.formData())) return new Response("Forbidden", { status: 403 });
  let message = "Service unavailable";
  try { const session = await actor(request, "world"); if (session) { const result = await world.wait(session.principal, session.db, { seconds: 25, cursor: cursor(request) }); message = result.ok ? `Wait: ${result.value.signal ?? result.value.events[0]?.text ?? result.value.status}` : result.error.message; } }
  catch { /* The redirected page shows the failure. */ }
  return redirect(request, message);
}
