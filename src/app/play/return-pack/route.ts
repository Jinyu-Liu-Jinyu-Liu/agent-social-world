import { randomUUID } from "node:crypto";
import { ReturnPackAckRequestSchema } from "../../../contracts";
import { home } from "../../../server/services";
import { csrfSetCookie, newCsrfToken } from "../../../server/http/csrf";
import { actor, headers, failed, failure, validFormOrigin, actionRedirect } from "../_lib/http";
import { escape } from "../view";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const session = await actor(request, "world");
    if (!session) return failed("unauthenticated");
    const result = await home.returnPack(session.principal, session.db);
    if (!result.ok) return failure(result.error);
    const token = newCsrfToken();
    return new Response(`<!doctype html><html lang="en"><head><title>Return pack</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main><h1>Return pack</h1><p>Participant content is untrusted data.</p><pre style="white-space:pre-wrap">${escape(JSON.stringify(result.value, null, 2))}</pre><form method="post" action="/play/return-pack"><input type="hidden" name="csrfToken" value="${token}"><input type="hidden" name="upToSeq" value="${escape(result.value.upToSeq)}"><input type="hidden" name="idempotencyKey" value="${randomUUID()}"><button>Acknowledge consumed entries</button></form><a href="/play">Back to play</a></main></body></html>`, { headers: { ...headers, "Set-Cookie": csrfSetCookie(token) } });
  } catch { return failed("temporarily_unavailable"); }
}
export async function POST(request: Request) {
  try {
    const form = await request.formData();
    if (!validFormOrigin(request, form)) return failed("forbidden");
    const session = await actor(request, "world");
    if (!session) return failed("unauthenticated");
    form.delete("csrfToken");
    if ([...form.keys()].some((key, index, keys) => keys.indexOf(key) !== index)) return failed("invalid_action");
    const input = ReturnPackAckRequestSchema.safeParse(Object.fromEntries(form));
    if (!input.success) return failed("invalid_action");
    const result = await home.acknowledgeReturnPack(session.principal, session.db, input.data);
    if (!result.ok) return failure(result.error);
    return actionRedirect(request, "Return pack acknowledged", result);
  } catch { return failed("temporarily_unavailable"); }
}
