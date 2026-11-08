import * as chat from "../../../../server/services/chat";
import { scheduleWakeDelivery } from "../../../../server/http/wake-after";
import { actor, validFormOrigin, failed, failure, actionRedirect } from "../../_lib/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const form = await request.formData().catch(() => null);
    if (!form) return failed("invalid_action");
    if (!validFormOrigin(request, form)) return failed("forbidden");
    const session = await actor(request, "world");
    if (!session) return failed((await actor(request, "binding")) ? "forbidden" : "unauthenticated");
    form.delete("csrfToken");
    if ([...form.keys()].some((key, index, keys) => keys.indexOf(key) !== index)) return failed("invalid_action");
    const result = await chat.send(session.principal, session.db, Object.fromEntries(form));
    if (!result.ok) return failure(result.error);
    scheduleWakeDelivery();
    const response = actionRedirect(request, "Message sent", result);
    response.headers.set("Location", `/play/chat?${new URLSearchParams({ thread: result.value.thread, result: "Message sent" })}`);
    return response;
  } catch { return failed("temporarily_unavailable"); }
}
