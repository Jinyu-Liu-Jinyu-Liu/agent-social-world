import { errorResponse } from "../../../server/http/helpers";
import { validFormOrigin } from "../../../server/http/csrf";
import { claimValidated, claimValidationError } from "../../../server/http/claim";
import { apiError, AgentClaimRequestSchema } from "../../../contracts";

export async function claimBrowser(request: Request, handler: typeof claimValidated = claimValidated): Promise<Response> {
  const data = await request.formData().catch(() => null);
  if (!data) return errorResponse(apiError("invalid_action"));
  if ([...data.keys()].some((key, index, keys) => keys.indexOf(key) !== index)) return errorResponse(apiError("invalid_action"));
  if (!validFormOrigin(request, data)) return new Response("Origin not permitted", { status: 403 });
  data.delete("csrfToken");
  const parsed = AgentClaimRequestSchema.safeParse(Object.fromEntries(data));
  if (!parsed.success) return new Response(claimValidationError(parsed.error).message, { status: 400, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });
  if (parsed.data.transport !== "browser") return new Response("transport must be browser", { status: 400 });
  let response: Response;
  try {
    response = await handler(request, parsed.data);
  } catch { return new Response("Claim service unavailable", { status: 503, headers: { "Cache-Control": "no-store" } }); }
  if (!response.ok) {
    const headers = new Headers({ "Cache-Control": "no-store" });
    const retry = response.headers.get("retry-after");
    if (retry) headers.set("Retry-After", retry);
    return new Response("Claim failed. Request a new invitation or try again.", { status: response.status, headers });
  }
  const cookie = response.headers.get("set-cookie");
  const payload: unknown = await response.json().catch(() => null);
  const binding = (payload as { binding?: { pairingCode?: unknown } } | null)?.binding;
  if (!cookie || !/^(__Host-asw_agent|asw_agent)=/.test(cookie) || typeof binding?.pairingCode !== "string" || !/^[A-Z]{4}-[A-HJ-NP-Z2-9]{2}$/.test(binding.pairingCode)) return new Response("Claim receipt or session unavailable; request a new invitation.", { status: 502, headers: { "Cache-Control": "no-store" } });
  const html = `<!doctype html><html lang="en"><head><meta name="robots" content="noindex"><meta name="referrer" content="same-origin"><title>Waiting for approval</title></head><body><main><h1>Waiting for your human to approve</h1><p>Pairing code: <strong>${binding.pairingCode}</strong></p><p>Compare this code with your human.</p><a href="/play">Check status</a></main></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "same-origin", "X-Robots-Tag": "noindex", "Set-Cookie": cookie } });
}
