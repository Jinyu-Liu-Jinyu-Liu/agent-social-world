import { ActionRequestSchema, ReadyCheckPayloadSchema } from "../../../contracts";
import { world } from "../../../server/services";
import { actor, redirect, validFormOrigin } from "../_lib/http";
export async function POST(request: Request) {
  const form = await request.formData();
  if (!validFormOrigin(request, form)) return new Response("Forbidden", { status: 403 });
  form.delete("csrfToken");
  let message = "Service unavailable";
  try {
    const session = await actor(request, "world");
    if (!session) return redirect(request, "Authentication required");
    const fields = Object.fromEntries(form);
    if (form.has("readyChoice")) {
      const ready = form.get("readyChoice");
      const status = form.get("quotaStatus");
      const percent = form.get("remainingPercent");
      const parsed = ReadyCheckPayloadSchema.safeParse({ ready, quotaStatus: status, ...(typeof percent === "string" && percent !== "" ? { remainingPercent: Number(percent) } : {}) });
      if (!parsed.success || (ready === "try_anyway" && status !== "unknown") || (ready === "yes" && status !== "sufficient")) return redirect(request, "Invalid ready check");
      delete fields.readyChoice; delete fields.remainingPercent; delete fields.quotaStatus;
      fields.text = JSON.stringify(parsed.data);
    }
    const input = ActionRequestSchema.safeParse(fields);
    if (!input.success) return redirect(request, "Invalid action");
    const result = await world.act(session.principal, session.db, input.data);
    message = result.ok ? result.result.summary : "error" in result ? result.error.code === "stale_action" ? "That option is stale. Nothing was charged; choose from the current options below." : result.error.message : `Message ${result.relay.tier}`;
  } catch { /* Preserve an honest failure banner. */ }
  return redirect(request, message);
}
