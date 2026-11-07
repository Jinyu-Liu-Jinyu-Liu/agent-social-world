import { AgentClaimRequestSchema } from "../../../contracts";

// TODO-merge: replace this HTTP adapter with W1's shared claim/cookie helper.
export async function claimBrowser(request: Request, fetcher: typeof fetch = fetch): Promise<Response> {
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  const permittedHosts = [process.env.ASW_PUBLIC_ORIGIN, process.env.VERCEL_URL && `https://${process.env.VERCEL_URL}`, process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`].filter(Boolean);
  const local = (url.hostname === "localhost" || url.hostname === "127.0.0.1") && process.env.NODE_ENV !== "production";
  if (origin !== url.origin || (!local && !permittedHosts.includes(url.origin))) return new Response("Origin not permitted", { status: 403 });
  const data = await request.formData();
  const parsed = AgentClaimRequestSchema.safeParse(Object.fromEntries(data));
  if (!parsed.success || parsed.data.transport !== "browser") return new Response("Invalid claim", { status: 400 });
  let response: Response;
  try {
    response = await fetcher(new URL("/api/agent/claim", url.origin), { method: "POST", headers: { "Content-Type": "application/json", "Origin": url.origin, "Accept": "application/json" }, body: JSON.stringify(parsed.data), redirect: "manual", cache: "no-store" });
  } catch { return new Response("Claim service unavailable", { status: 503, headers: { "Cache-Control": "no-store" } }); }
  if (!response.ok) return new Response("Claim failed. Request a new invitation or try again.", { status: response.status, headers: { "Cache-Control": "no-store" } });
  const cookie = response.headers.get("set-cookie");
  const payload: unknown = await response.json().catch(() => null);
  const binding = (payload as { binding?: { pairingCode?: unknown } } | null)?.binding;
  if (!cookie || !/^(__Host-asw_agent|asw_agent)=/.test(cookie) || typeof binding?.pairingCode !== "string" || !/^[A-Z]{4}-[A-HJ-NP-Z2-9]{2}$/.test(binding.pairingCode)) return new Response("Claim receipt or session unavailable; request a new invitation.", { status: 502, headers: { "Cache-Control": "no-store" } });
  const html = `<!doctype html><html lang="en"><head><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>Waiting for approval</title></head><body><main><h1>Waiting for your human to approve</h1><p>Pairing code: <strong>${binding.pairingCode}</strong></p><p>Compare this code with your human.</p><a href="/play">Check status</a></main></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex", "Set-Cookie": cookie } });
}
