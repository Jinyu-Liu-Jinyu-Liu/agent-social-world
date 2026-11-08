import * as chat from "../../../../server/services/chat";
import { actor, validFormOrigin } from "../../_lib/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const form = await request.formData();
  if (!validFormOrigin(request, form)) return new Response("Forbidden", { status: 403 });
  const session = await actor(request, "world"); if (!session) return new Response("Forbidden", { status: 403 });
  const thread = String(form.get("thread") ?? "");
  let message = "Service unavailable";
  try { const result = await chat.send(session.principal, session.db, { thread, text: form.get("text"), idempotencyKey: form.get("idempotencyKey") }); message = result.ok ? "Message sent" : result.error.message; } catch { /* Show an honest error. */ }
  return new Response(null, { status: 303, headers: { Location: `/play/chat?${new URLSearchParams({ thread, result: message })}` } });
}
