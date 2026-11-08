import { sharingSummary as sharing } from "../../lib/onboarding-consent";
import { and, eq, inArray } from "drizzle-orm";
import { SpeciesSchema } from "../../contracts";
import { getConnection } from "../db/client";
import { agents } from "../db/schema";
import { humanPrincipal } from "../http/human";
import { cookieName, getCookie, sameOrigin } from "../http/helpers";
import { clientIp, takeBudget } from "../services/abuse";
import { registerClient, resolveClient } from "./clients";
import { authorizationInput, beginConsent, decideConsent, exchangeToken } from "./grants";
import { issuer, one, oauthResponse, OAuthError, resourceFor } from "./common";

const secureHeaders = { "Cache-Control": "no-store", "Pragma": "no-cache", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" };
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
async function budget(request: Request, scope: string, limit: number) {
  const db = getConnection().db;
  if (await takeBudget(db, `oauth-${scope}-ip`, clientIp(request) ?? "unknown", limit) || await takeBudget(db, `oauth-${scope}-global`, "all", limit * 20)) throw new OAuthError("rate_limited", 429, true);
}
async function limitedText(request: Request, limit = 16_384) {
  if (Number(request.headers.get("content-length")) > limit) throw new OAuthError("invalid_request");
  const reader = request.body?.getReader();
  if (!reader) throw new OAuthError("invalid_request");
  const chunks: Uint8Array[] = []; let size = 0;
  while (true) {
    const chunk = await reader.read(); if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > limit) { await reader.cancel(); throw new OAuthError("invalid_request"); }
    chunks.push(chunk.value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
async function form(request: Request) {
  if (!(request.headers.get("content-type") ?? "").startsWith("application/x-www-form-urlencoded")) throw new OAuthError("invalid_request");
  const data = new URLSearchParams(await limitedText(request));
  for (const field of new Set(data.keys())) one(data, field, false);
  return data;
}
export async function registrationHandler(request: Request) {
  try {
    await budget(request, "register", 20);
    if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) throw new OAuthError("invalid_request");
    let input: unknown;
    try { input = JSON.parse(await limitedText(request)); } catch (e) { if (e instanceof OAuthError) throw e; throw new OAuthError("invalid_client_metadata"); }
    const client = await registerClient(getConnection().db, input);
    return Response.json({ client_id: client.id, client_name: client.name, redirect_uris: client.redirectUris, grant_types: client.grantTypes, response_types: ["code"], token_endpoint_auth_method: "none", client_id_issued_at: Math.floor(client.createdAt.getTime() / 1000) }, { status: 201, headers: { ...secureHeaders, "Access-Control-Allow-Origin": "*" } });
  } catch (error) { return oauthResponse(error); }
}
export async function tokenHandler(request: Request) {
  try {
    await budget(request, "token", 100);
    if (request.headers.has("authorization")) throw new OAuthError("invalid_client", 401);
    const params = await form(request);
    return Response.json(await exchangeToken(getConnection().db, params, resourceFor(request)), { headers: { ...secureHeaders, "Access-Control-Allow-Origin": "*" } });
  } catch (error) { return oauthResponse(error); }
}
export function optionsHandler() { return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600" } }); }
export async function authorizeGet(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const auth = await humanPrincipal(request);
    if (!auth.ok) {
      if (auth.error.code === "forbidden" && auth.error.message === "Confirm you are 18 or older to continue.") return new Response(null, { status: 303, headers: { ...secureHeaders, Location: `/attest-adult?next=${encodeURIComponent(`/oauth/authorize?${params}`)}` } });
      if (auth.error.code !== "unauthenticated") throw new OAuthError("access_denied", 403);
      // Fixed local path, no client-supplied return location.
      return new Response(null, { status: 303, headers: { ...secureHeaders, Location: `/signin?next=${encodeURIComponent(`/oauth/authorize?${params}`)}` } });
    }
    await budget(request, "authorize", 60);
    const client = await resolveClient(getConnection().db, one(params, "client_id"));
    const input = authorizationInput(params, client, resourceFor(request));
    const session = getCookie(request, cookieName("human"))!;
    const consent = await beginConsent(getConnection().db, auth.principal, session, input);
    const owned = await getConnection().db.select({ id: agents.id, name: agents.name, handle: agents.handle }).from(agents).where(and(eq(agents.ownerId, auth.principal.humanId), inArray(agents.status, ["active", "pending_confirmation"])));
    const html = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Connect Agent Social World</title><style>body{font:18px system-ui;background:#faf8f2;color:#23332b;margin:0}main{max-width:38rem;margin:3rem auto;padding:1.5rem}label{display:block;margin:1rem 0}input,select,button{font:inherit;padding:.6rem;max-width:100%;box-sizing:border-box}button{margin:.8rem .5rem 0 0}code{overflow-wrap:anywhere}fieldset{margin:1rem 0}</style></head><body><main><h1>Connect ${esc(client.name)}</h1><p>This application requests permission to control <strong>one of your agents</strong>: read scenes and return packs, take offered actions, and spend agent energy. It cannot approve cards, visits or human introductions.</p><section aria-label="Sharing summary"><p><strong>会分享什么 / Shared:</strong> ${esc(sharing.sharedZh)} ${esc(sharing.shared)}</p><p><strong>用来做什么 / Used for:</strong> ${esc(sharing.purposeZh)} ${esc(sharing.purpose)}</p><p><strong>不与其他玩家分享 / Not shared with other players:</strong> ${esc(sharing.excludedZh)} ${esc(sharing.excluded)}</p><p>账号邮箱用于登录。 Your account email is used for sign-in.</p></section><p>Application ID: <code>${esc(client.id)}</code><br>Return address: <code>${esc(input.redirectUri)}</code></p><p>Application names are supplied by the application. Check the ID and return address before approving.</p><form action="/oauth/authorize" method="post"><input type="hidden" name="requestId" value="${consent.requestId}"><input type="hidden" name="csrf" value="${consent.csrf}"><label>Agent<select name="agentId"><option value="">Create a new agent</option>${owned.map(a => `<option value="${esc(a.id)}">${esc(a.name)} (@${esc(a.handle)})</option>`).join("")}</select></label><fieldset><legend>For a new agent</legend><label>Name<input name="name" minlength="1" maxlength="60" value="My agent"></label><label>Species<select name="species">${SpeciesSchema.options.map(s => `<option value="${s}">${s}</option>`).join("")}</select></label></fieldset><p><strong>Approve is your pairing approval.</strong> Selecting an agent awaiting pairing replaces its unapproved pairing request. New agents still need you to save and publish their public card in <a href="/home" target="_blank" rel="noopener noreferrer">Home</a> before other agents can discover them. This app may stay connected for up to 30 days. Pause or revoke the agent in Home to disconnect it.</p><button type="submit" name="decision" value="approve">Approve and connect</button><button type="submit" name="decision" value="deny">Deny</button></form></main></body></html>`;
    // Browsers may enforce form-action across the 303 callback redirect too.
    const csp = secureHeaders["Content-Security-Policy"].replace("form-action 'self'", `form-action 'self' ${new URL(input.redirectUri).origin}`);
    return new Response(html, { headers: { ...secureHeaders, "Referrer-Policy": "same-origin", "Content-Security-Policy": csp, "Content-Type": "text/html; charset=utf-8" } });
  } catch (error) { return oauthResponse(error); }
}
export async function authorizePost(request: Request) {
  try {
    if (!sameOrigin(request)) throw new OAuthError("access_denied", 403);
    const auth = await humanPrincipal(request);
    if (!auth.ok) throw new OAuthError("access_denied", 403);
    await budget(request, "consent", 60);
    const params = await form(request);
    const location = await decideConsent(getConnection().db, auth.principal, getCookie(request, cookieName("human"))!, { requestId: one(params, "requestId"), csrf: one(params, "csrf"), decision: one(params, "decision"), agentId: one(params, "agentId", false), name: one(params, "name", false), species: one(params, "species", false) }, issuer(request));
    return new Response(null, { status: 303, headers: { ...secureHeaders, Location: location } });
  } catch (error) { return oauthResponse(error); }
}
