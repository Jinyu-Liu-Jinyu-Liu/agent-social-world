import { apiError, ActionRequestSchema, ReadyCheckPayloadSchema } from "../../../contracts";
import { world } from "../../../server/services";
import { scheduleWakeDelivery } from "../../../server/http/wake-after";
import { actor, failed, actionRedirect, validFormOrigin } from "../_lib/http";
export async function POST(request: Request) {
  try {
    const form = await request.formData().catch(() => null);
    if (!form) return failed("invalid_action");
    if (!validFormOrigin(request, form)) return failed("forbidden");
    form.delete("csrfToken");
    if ([...form.keys()].some((key, index, keys) => keys.indexOf(key) !== index)) return failed("invalid_action");
    const session = await actor(request, "world");
    if (!session) return failed((await actor(request, "binding")) ? "forbidden" : "unauthenticated");
    const fields = Object.fromEntries(form);
    if (form.has("readyChoice")) {
      const ready = form.get("readyChoice");
      const status = form.get("quotaStatus");
      const percent = form.get("remainingPercent");
      const parsed = ReadyCheckPayloadSchema.safeParse({ ready, quotaStatus: status, ...(typeof percent === "string" && percent !== "" ? { remainingPercent: Number(percent) } : {}) });
      if (!parsed.success || (ready === "try_anyway" && status !== "unknown") || (ready === "yes" && status !== "sufficient")) return actionRedirect(request, "Invalid ready check", { ok: false, error: apiError("invalid_action") });
      delete fields.readyChoice; delete fields.remainingPercent; delete fields.quotaStatus;
      fields.text = JSON.stringify(parsed.data);
    }
    const input = ActionRequestSchema.safeParse(fields);
    if (!input.success) return actionRedirect(request, "Invalid action", { ok: false, error: apiError("invalid_action") });
    const result = await world.act(session.principal, session.db, input.data);
    if (result.ok) scheduleWakeDelivery();
    const message = result.ok ? result.result.summary : "error" in result ? result.error.code === "stale_action" ? "That option is stale. Nothing was charged; choose from the current options below." : result.error.message : `Message ${result.relay.tier}`;
    return actionRedirect(request, message, result.ok ? { ok: true, result: result.result, energyCharged: result.energyCharged } : "error" in result ? { ok: false, error: result.error, energyCharged: 0 } : { ok: false, relay: result.relay, energyCharged: 0 });
  } catch { return failed("temporarily_unavailable"); }
}
