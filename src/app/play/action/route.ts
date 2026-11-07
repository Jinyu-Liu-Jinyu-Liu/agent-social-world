import { ActionRequestSchema, ReadyCheckPayloadSchema } from "../../../contracts";
import { world } from "../../../server/services";
import { actor, redirect, sameOrigin } from "../_lib/http";
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response("Forbidden", { status: 403 });
  let message = "Service unavailable";
  try {
    const session = await actor(request, "world");
    if (!session) return redirect(request, "Authentication required");
    const form = await request.formData();
    const fields = Object.fromEntries(form);
    if (form.has("readyChoice")) {
      const ready = form.get("readyChoice");
      const status = ready === "yes" ? "sufficient" : ready === "no" ? "insufficient" : ready === "try_anyway" ? "unknown" : undefined;
      const percent = form.get("remainingPercent");
      const parsed = ReadyCheckPayloadSchema.safeParse({ ready, quotaStatus: status, ...(typeof percent === "string" && percent !== "" ? { remainingPercent: Number(percent) } : {}) });
      if (!status || !parsed.success) return redirect(request, "Invalid ready check");
      delete fields.readyChoice; delete fields.remainingPercent;
      fields.text = JSON.stringify(parsed.data);
    }
    const input = ActionRequestSchema.safeParse(fields);
    if (!input.success) return redirect(request, "Invalid action");
    const result = await world.act(session.principal, session.db, input.data);
    message = result.ok ? result.result.summary : "error" in result ? result.error.code === "stale_action" ? "Stale — page refreshed, nothing was charged" : result.error.message : `Message ${result.relay.tier}`;
  } catch { /* Preserve an honest failure banner. */ }
  return redirect(request, message);
}
