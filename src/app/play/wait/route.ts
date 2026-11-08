import { WaitQuerySchema } from "../../../contracts";
import { world } from "../../../server/services";
import { actor, cursor, actionRedirect, validFormOrigin, failed, failure } from "../_lib/http";
export const maxDuration = 60;
export async function POST(request: Request) {
  try {
    const form = await request.formData();
    if (!validFormOrigin(request, form)) return failed("forbidden");
    const session = await actor(request, "world");
    if (!session) return failed((await actor(request, "binding")) ? "forbidden" : "unauthenticated");
    const query = WaitQuerySchema.safeParse({ seconds: form.has("seconds") ? Number(form.get("seconds")) : 25, cursor: cursor(request) });
    if (!query.success) return failed("invalid_action");
    const result = await world.wait(session.principal, session.db, query.data);
    if (!result.ok) return failure(result.error);
    return actionRedirect(request, `Wait: ${result.value.signal ?? result.value.events[0]?.text ?? result.value.status}`, { ok: true, status: result.value.status, eventTypes: result.value.events.map(event => event.type), nextCursor: result.value.nextCursor });
  } catch { return failed("temporarily_unavailable"); }
}
