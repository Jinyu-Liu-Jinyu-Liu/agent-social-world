import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb } from "../db/client";
import { agents, agentBindings, agentCredentials, humanSessions, humans, oauthAccessTokens, oauthCodes, oauthConsents, oauthGrants, oauthRefreshTokens, oauthClients } from "../db/schema";
import { authenticateAgent, pauseAgent, resumeAgent, revokeAgent } from "../services/identity";
import { authenticateOAuth, authorizationInput, beginConsent, decideConsent, exchangeToken } from "./grants";
import { parseMetadata, registerClient, resolveClient, metadataUrl, publicIPv4 } from "./clients";
import { challengeFor, hash, secret, issuer, resourceFor } from "./common";
import { authorizeGet, authorizePost, registrationHandler, tokenHandler } from "./http";
import { POST as mcp } from "../../app/api/mcp/route";
import { GET as discovery } from "../../app/.well-known/oauth-protected-resource/route";
import { GET as serverDiscovery } from "../../app/.well-known/oauth-authorization-server/route";
import { GET as safetyGet, POST as safetyPost } from "../../app/api/human/safety/route";
import { POST as reportPost } from "../../app/api/human/reports/route";
import { cookieName, sessionCookie } from "../http/helpers";

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("../db/client", async importOriginal => ({ ...await importOriginal<typeof import("../db/client")>(), getConnection: () => ({ db: state.db }) }));
const connection = createTestDb(), db = connection.db;
const origin = "http://localhost:6300", resource = `${origin}/api/mcp`, redirectUri = "https://client.example/callback?fixed=1";
const owner = { kind: "human" as const, humanId: "hum_oauth" }, session = secret();
let sequence = 0;
beforeAll(async () => {
  state.db = db;
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  await db.insert(humans).values([{ id: owner.humanId, email: "oauth@example.test", passwordHash: "unused", adultAttestedAt: new Date(), publicName: "Owner", latitude: 36, longitude: -79, placeLabel: "Durham", plazaRangeKm: 5 }, { id: "hum_other", email: "other@example.test", passwordHash: "unused", adultAttestedAt: new Date(), publicName: "Other", latitude: 36, longitude: -79, placeLabel: "Durham", plazaRangeKm: 5 }]);
  await db.insert(humanSessions).values({ tokenHash: hash(session), humanId: owner.humanId, expiresAt: new Date(Date.now() + 3600_000) });
});
afterAll(async () => { await connection.client.close(); vi.restoreAllMocks(); });
async function setup() {
  const client = await registerClient(db, { client_name: `Scripted client ${sequence++}`, redirect_uris: [redirectUri], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"] });
  const verifier = secret();
  const params = new URLSearchParams({ client_id: client.id, redirect_uri: redirectUri, response_type: "code", code_challenge: challengeFor(verifier), code_challenge_method: "S256", resource, state: "opaque-state&exact=✓" });
  const input = authorizationInput(params, client, resource);
  const consent = await beginConsent(db, owner, session, input);
  const approve = { ...consent, decision: "approve", name: "Little Fox", species: "fox" };
  return { client, verifier, params, consent, approve };
}
async function authorize() {
  const flow = await setup();
  const location = await decideConsent(db, owner, session, flow.approve, origin);
  const url = new URL(location), code = url.searchParams.get("code")!;
  const tokenParams = new URLSearchParams({ grant_type: "authorization_code", client_id: flow.client.id, redirect_uri: redirectUri, code, code_verifier: flow.verifier, resource });
  const [row] = await db.select({ grant: oauthGrants }).from(oauthCodes).innerJoin(oauthGrants, eq(oauthCodes.grantId, oauthGrants.id)).where(eq(oauthCodes.hash, hash(code)));
  return { ...flow, code, url, tokenParams, grant: row.grant };
}
const refreshParams = (clientId: string, refresh: string) => new URLSearchParams({ grant_type: "refresh_token", client_id: clientId, refresh_token: refresh, resource });
async function callMcp(token: string, name = "asw_look") {
  const response = await mcp(new Request(resource, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: {} } }) }));
  const text = await response.text();
  const json = text.startsWith("data:") || text.includes("\ndata:") ? JSON.parse(text.split("\n").find(line => line.startsWith("data:"))!.slice(5)) : JSON.parse(text);
  return { response, json };
}

test("discovery advertises S256, CIMD, DCR and resource_metadata on MCP 401", async () => {
  const metadata = await (await discovery(new Request(`${origin}/.well-known/oauth-protected-resource`))).json();
  expect(metadata).toMatchObject({ resource, authorization_servers: [origin], scopes_supported: ["asw:agent"] });
  const server = await (await serverDiscovery(new Request(`${origin}/.well-known/oauth-authorization-server`))).json();
  expect(server).toMatchObject({ issuer: origin, code_challenge_methods_supported: ["S256"], client_id_metadata_document_supported: true, token_endpoint_auth_methods_supported: ["none"] });
  const denied = await mcp(new Request(resource, { method: "POST" }));
  expect(denied.status).toBe(401); expect(denied.headers.get("www-authenticate")).toContain(`resource_metadata="${origin}/.well-known/oauth-protected-resource"`);
});

test("full PKCE flow pairs once, preserves state/issuer, stores hashes, calls real MCP asw_look and leaves card unpublished", async () => {
  const flow = await authorize();
  expect(flow.url.searchParams.get("state")).toBe("opaque-state&exact=✓"); expect(flow.url.searchParams.get("iss")).toBe(origin);
  const [codeRow] = await db.select().from(oauthCodes).where(eq(oauthCodes.hash, hash(flow.code)));
  expect(codeRow.hash).not.toBe(flow.code); expect(codeRow.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(60_000);
  const tokens = await exchangeToken(db, flow.tokenParams, resource);
  expect(tokens.expires_in).toBeLessThanOrEqual(3600); expect(tokens.refresh_token).toMatch(/^asw_rt_/);
  const principal = await authenticateOAuth(db, tokens.access_token, resource);
  expect(principal).toMatchObject({ kind: "agent", agentId: flow.grant.agentId, ownerId: owner.humanId });
  const [binding] = await db.select().from(agentBindings).where(eq(agentBindings.id, flow.grant.bindingId));
  expect(binding.status).toBe("active"); expect(binding.approvedAt).not.toBeNull();
  const access = await db.select().from(oauthAccessTokens).where(eq(oauthAccessTokens.grantId, flow.grant.id));
  const refresh = await db.select().from(oauthRefreshTokens).where(eq(oauthRefreshTokens.grantId, flow.grant.id));
  expect(access[0].hash).toBe(hash(tokens.access_token)); expect(refresh[0].hash).toBe(hash(tokens.refresh_token!));
  const called = await callMcp(tokens.access_token);
  expect(called.response.status).toBe(200); expect(called.json.result.structuredContent.ok).toBe(true);
  expect(JSON.stringify(called.json.result)).toContain("cannot see you yet");
});

test("wrong PKCE verifier, client, redirect, audience and duplicate parameter cannot redeem a code", async () => {
  const flow = await authorize();
  for (const [key, value, error] of [["code_verifier", secret(), "invalid_grant"], ["client_id", "wrong", "invalid_grant"], ["redirect_uri", `${redirectUri}&extra=1`, "invalid_grant"], ["resource", "https://elsewhere.example/api/mcp", "invalid_target"]]) {
    const p = new URLSearchParams(flow.tokenParams); p.set(key, value);
    await expect(exchangeToken(db, p, resource)).rejects.toMatchObject({ code: error });
  }
  const duplicate = new URLSearchParams(flow.tokenParams); duplicate.append("resource", resource);
  await expect(exchangeToken(db, duplicate, resource)).rejects.toMatchObject({ code: "invalid_request" });
  expect(await exchangeToken(db, flow.tokenParams, resource)).toHaveProperty("access_token");
});

test("code is single use and replay revokes tokens issued from that code", async () => {
  const flow = await authorize(), tokens = await exchangeToken(db, flow.tokenParams, resource);
  await expect(exchangeToken(db, flow.tokenParams, resource)).rejects.toMatchObject({ code: "invalid_grant" });
  expect(await authenticateOAuth(db, tokens.access_token, resource)).toBeNull();
});

test("expired codes and access tokens fail closed", async () => {
  const flow = await authorize();
  await db.update(oauthCodes).set({ expiresAt: new Date(0) }).where(eq(oauthCodes.hash, hash(flow.code)));
  await expect(exchangeToken(db, flow.tokenParams, resource)).rejects.toMatchObject({ code: "invalid_grant" });
  const next = await authorize(), tokens = await exchangeToken(db, next.tokenParams, resource);
  await db.update(oauthAccessTokens).set({ expiresAt: new Date(0) }).where(eq(oauthAccessTokens.hash, hash(tokens.access_token)));
  expect(await authenticateOAuth(db, tokens.access_token, resource)).toBeNull();
});

test("refresh rotation and ancestor reuse revoke the entire family including newest access/refresh", async () => {
  const flow = await authorize(), first = await exchangeToken(db, flow.tokenParams, resource);
  const second = await exchangeToken(db, refreshParams(flow.client.id, first.refresh_token!), resource);
  const third = await exchangeToken(db, refreshParams(flow.client.id, second.refresh_token!), resource);
  expect(second.refresh_token).not.toBe(first.refresh_token);
  await expect(exchangeToken(db, refreshParams(flow.client.id, first.refresh_token!), resource)).rejects.toMatchObject({ code: "invalid_grant" });
  for (const token of [first, second, third]) expect(await authenticateOAuth(db, token.access_token, resource)).toBeNull();
  await expect(exchangeToken(db, refreshParams(flow.client.id, third.refresh_token!), resource)).rejects.toMatchObject({ code: "invalid_grant" });
});

test("concurrent refresh attempts issue at most one response and revoke its family on reuse", async () => {
  const flow = await authorize(), tokens = await exchangeToken(db, flow.tokenParams, resource);
  const result = await Promise.allSettled([exchangeToken(db, refreshParams(flow.client.id, tokens.refresh_token!), resource), exchangeToken(db, refreshParams(flow.client.id, tokens.refresh_token!), resource)]);
  expect(result.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect((await db.select().from(oauthGrants).where(eq(oauthGrants.id, flow.grant.id)))[0].revokedAt).not.toBeNull();
});

test("pause permanently revokes OAuth even after resume; revoke rejects code and tokens", async () => {
  const flow = await authorize(), tokens = await exchangeToken(db, flow.tokenParams, resource);
  expect((await pauseAgent(owner, db, { agentId: flow.grant.agentId, idempotencyKey: `pause_${secret()}` })).ok).toBe(true);
  expect(await authenticateOAuth(db, tokens.access_token, resource)).toBeNull();
  expect((await resumeAgent(owner, db, { agentId: flow.grant.agentId, idempotencyKey: `resume_${secret()}` })).ok).toBe(true);
  expect(await authenticateOAuth(db, tokens.access_token, resource)).toBeNull();
  await expect(exchangeToken(db, refreshParams(flow.client.id, tokens.refresh_token!), resource)).rejects.toMatchObject({ code: "invalid_grant" });
  const revoked = await authorize();
  expect((await revokeAgent(owner, db, { agentId: revoked.grant.agentId, idempotencyKey: `revoke_${secret()}` })).ok).toBe(true);
  await expect(exchangeToken(db, revoked.tokenParams, resource)).rejects.toMatchObject({ code: "invalid_grant" });
});

test("access token audience is checked independently at the MCP resource", async () => {
  const flow = await authorize(), tokens = await exchangeToken(db, flow.tokenParams, resource);
  expect(await authenticateOAuth(db, tokens.access_token, "https://wrong.example/api/mcp")).toBeNull();
  await db.update(oauthGrants).set({ resource: "https://wrong.example/api/mcp" }).where(eq(oauthGrants.id, flow.grant.id));
  const response = await mcp(new Request(resource, { method: "POST", headers: { Authorization: `Bearer ${tokens.access_token}` } }));
  expect(response.status).toBe(401);
});

test("existing bearer key still calls the same MCP tool and pause keeps binding status readable", async () => {
  const flow = await authorize(), key = secret();
  await db.insert(agentCredentials).values({ id: secret(), agentId: flow.grant.agentId, bindingId: flow.grant.bindingId, kind: "bearer", hash: hash(key) });
  expect((await callMcp(key)).json.result.structuredContent.ok).toBe(true);
  await pauseAgent(owner, db, { agentId: flow.grant.agentId, idempotencyKey: `pause_${secret()}` });
  expect((await callMcp(key, "asw_binding_status")).json.result.structuredContent.ok).toBe(true);
  expect((await callMcp(key)).json.result.structuredContent).toMatchObject({ error: { code: "forbidden" } });
});

test("consent rejects CSRF, different session, agent principal, foreign agent, replay and expiry", async () => {
  const flow = await setup();
  for (const [principal, token, input] of [[owner, session, { ...flow.approve, csrf: secret() }], [owner, secret(), flow.approve], [{ kind: "agent", agentId: "agt_fake", ownerId: owner.humanId }, session, flow.approve], [{ kind: "human", humanId: "hum_other" }, session, flow.approve]] as const) {
    await expect(decideConsent(db, principal, token, input, origin)).rejects.toMatchObject({ code: "access_denied" });
  }
  await db.insert(agents).values({ id: "agt_foreign", ownerId: "hum_other", name: "Foreign", species: "cat", handle: "cat-foreign", runtime: "other", status: "active", resetsAt: new Date() });
  await expect(decideConsent(db, owner, session, { ...flow.approve, agentId: "agt_foreign" }, origin)).rejects.toMatchObject({ code: "access_denied" });
  const denied = new URL(await decideConsent(db, owner, session, { ...flow.approve, decision: "deny" }, origin));
  expect(denied.searchParams.get("error")).toBe("access_denied"); expect(denied.searchParams.has("code")).toBe(false);
  await expect(decideConsent(db, owner, session, flow.approve, origin)).rejects.toMatchObject({ code: "invalid_request" });
  const expired = await setup();
  await db.update(oauthConsents).set({ expiresAt: new Date(0) }).where(eq(oauthConsents.requestHash, hash(expired.consent.requestId)));
  await expect(decideConsent(db, owner, session, expired.approve, origin)).rejects.toMatchObject({ code: "invalid_request" });
});

test("owned-agent selection does not duplicate the agent and consent cannot be replayed", async () => {
  const first = await authorize(), next = await setup();
  await decideConsent(db, owner, session, { ...next.approve, agentId: first.grant.agentId }, origin);
  expect(await db.select().from(oauthGrants).where(and(eq(oauthGrants.agentId, first.grant.agentId)))).toHaveLength(2);
  await expect(decideConsent(db, owner, session, next.approve, origin)).rejects.toMatchObject({ code: "invalid_request" });
});

test("redirect exact matching, S256-only, supported scope and species/name rules", async () => {
  const flow = await setup();
  for (const [key, value] of [["redirect_uri", `${redirectUri}&wrong=1`], ["code_challenge_method", "plain"], ["scope", "human:approve"]]) {
    const params = new URLSearchParams(flow.params); params.set(key, value);
    expect(() => authorizationInput(params, flow.client, resource)).toThrow();
  }
  for (const input of [{ ...flow.approve, species: "dragon" }, { ...flow.approve, name: "" }, { ...flow.approve, name: "x".repeat(61) }]) await expect(decideConsent(db, owner, session, input, origin)).rejects.toMatchObject({ code: "invalid_request" });
  expect(() => parseMetadata({ redirect_uris: ["https://evil.example/#fragment"] })).toThrow();
  expect(() => parseMetadata({ redirect_uris: ["javascript:alert(1)"] })).toThrow();
  expect(() => parseMetadata({ redirect_uris: ["https://evil;form-action.example/callback"] })).toThrow();
  expect(() => parseMetadata({ redirect_uris: [redirectUri], token_endpoint_auth_method: "client_secret_basic" })).toThrow();
});

test("CIMD validates URL identity and metadata, caches briefly, blocks SSRF URL forms", async () => {
  const id = "https://app.example/oauth/client.json";
  const load = vi.fn().mockResolvedValue({ client_id: id, client_name: "Metadata app", redirect_uris: [redirectUri], token_endpoint_auth_method: "none" });
  expect((await resolveClient(db, id, load)).id).toBe(id);
  await resolveClient(db, id, load); expect(load).toHaveBeenCalledTimes(1);
  await expect(resolveClient(db, "https://other.example/client.json", load)).rejects.toMatchObject({ code: "invalid_client" });
  for (const url of ["http://localhost/client.json", "https://127.0.0.1/client.json", "https://user:pass@app.example/client.json", "https://app.example/", "https://app.example/a/../client.json", "https://app.example/%2e%2e/client.json", "https://app.example/client.json#fragment"]) expect(() => metadataUrl(url)).toThrow();
  for (const ip of ["127.0.0.1", "10.0.0.1", "169.254.169.254", "100.64.0.1", "172.16.0.1", "192.168.1.1", "::1", "224.0.0.1"]) expect(publicIPv4(ip)).toBe(false);
  expect(publicIPv4("8.8.8.8")).toBe(true);
});

test("Claude metadata and dynamic registration retain only supported grant types", async () => {
  const document = {
    client_id: "https://claude.ai/oauth/mcp-oauth-client-metadata",
    client_name: "Claude",
    client_uri: "https://claude.ai",
    redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
    grant_types: ["authorization_code", "refresh_token", "urn:ietf:params:oauth:grant-type:jwt-bearer"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  };
  const supported = ["authorization_code", "refresh_token"];
  const client = await resolveClient(db, document.client_id, async () => document);
  expect(client.grantTypes).toEqual(supported);
  expect((await db.select().from(oauthClients).where(eq(oauthClients.id, client.id)))[0].grantTypes).toEqual(supported);
  const response = await registrationHandler(new Request(`${origin}/oauth/register`, { method: "POST", headers: { "Content-Type": "application/json", "x-real-ip": "claude-registration" }, body: JSON.stringify(document) }));
  expect(response.status).toBe(201);
  const registered = await response.json();
  expect(registered.grant_types).toEqual(supported);
  expect((await db.select().from(oauthClients).where(eq(oauthClients.id, registered.client_id)))[0].grantTypes).toEqual(supported);
  expect((await registerClient(db, { ...document, grant_types: [...document.grant_types].reverse() })).id).toBe(registered.client_id);

  const withoutCode = { ...document, grant_types: ["refresh_token", document.grant_types[2]] };
  await expect(registerClient(db, withoutCode)).rejects.toMatchObject({ code: "invalid_client_metadata" });
  await expect(resolveClient(db, "https://missing-grant.example/client.json", async () => ({ ...withoutCode, client_id: "https://missing-grant.example/client.json" }))).rejects.toMatchObject({ code: "invalid_client_metadata" });
  for (const grant_types of [["authorization_code", ""], ["authorization_code", "x".repeat(2049)], Array(11).fill("authorization_code")]) {
    expect(() => parseMetadata({ ...document, grant_types })).toThrow();
  }
  const token = await tokenHandler(new Request(`${origin}/oauth/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "x-real-ip": "claude-token" }, body: new URLSearchParams({ grant_type: document.grant_types[2], client_id: client.id, resource }) }));
  expect(token.status).toBe(400);
  expect(await token.json()).toMatchObject({ error: "unsupported_grant_type", retryable: false });
});

test("CIMD requires its explicit client_name instead of using the DCR default", async () => {
  const id = "https://missing-name.example/client.json";
  await expect(resolveClient(db, id, async () => ({ client_id: id, redirect_uris: [redirectUri] }))).rejects.toMatchObject({ code: "invalid_client_metadata" });
});

test("HTTP consent requires human session, exact origin and CSRF; renders untrusted name escaped", async () => {
  const client = await registerClient(db, { client_name: '<script>alert("app")</script>', redirect_uris: [redirectUri] });
  const params = new URLSearchParams({ client_id: client.id, redirect_uri: redirectUri, response_type: "code", code_challenge: challengeFor(secret()), code_challenge_method: "S256", resource });
  const login = await authorizeGet(new Request(`${origin}/oauth/authorize?${params}`));
  expect(login.status).toBe(303); expect(login.headers.get("location")).toMatch(/^\/signin\?next=/);
  const headers = { Cookie: `asw_human=${session}` };
  const response = await authorizeGet(new Request(`${origin}/oauth/authorize?${params}`, { headers }));
  expect(response.headers.get("referrer-policy")).toBe("same-origin");
  const html = await response.text();
  expect(html).not.toContain('<script>alert("app")</script>'); expect(html).toContain("&lt;script&gt;");
  expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  expect(response.headers.get("content-security-policy")).toContain("form-action 'self' https://client.example;");
  const requestId = /name="requestId" value="([^"]+)"/.exec(html)![1], csrf = /name="csrf" value="([^"]+)"/.exec(html)![1];
  const body = new URLSearchParams({ requestId, csrf, decision: "deny" });
  const post = (originHeader: string, cookie = headers.Cookie, value = body) => authorizePost(new Request(`${origin}/oauth/authorize`, { method: "POST", headers: { Cookie: cookie, Origin: originHeader, "Content-Type": "application/x-www-form-urlencoded" }, body: value }));
  expect((await post("https://attacker.example")).status).toBe(403);
  expect((await post(origin, "")).status).toBe(403);
  const bad = new URLSearchParams(body); bad.set("csrf", secret()); expect((await post(origin, headers.Cookie, bad)).status).toBe(403);
  expect((await post(origin)).status).toBe(303);
});

test("registration retries are idempotent; registration and token endpoints rate-limit malformed floods", async () => {
  const input = { client_name: "Retry client", redirect_uris: [redirectUri] };
  expect((await registerClient(db, input)).id).toBe((await registerClient(db, input)).id);
  let response: Response | undefined;
  for (let i = 0; i < 21; i++) response = await registrationHandler(new Request(`${origin}/oauth/register`, { method: "POST", headers: { "Content-Type": "application/json", "x-real-ip": "registration-flood" }, body: "{}" }));
  expect(response!.status).toBe(429); expect(await response!.json()).toMatchObject({ error: "rate_limited", retryable: true });
  for (let i = 0; i < 101; i++) response = await tokenHandler(new Request(`${origin}/oauth/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "x-real-ip": "token-flood" }, body: "grant_type=unknown" }));
  expect(response!.status).toBe(429); expect(response!.headers.has("retry-after")).toBe(true);
});


test("production discovery ignores request Host and requires a configured canonical HTTPS origin", () => {
  vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("ASW_PUBLIC_ORIGIN", "https://world.example");
  vi.stubEnv("APP_BASE_URL", ""); vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
  const request = new Request("https://attacker.example/api/mcp");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    expect(issuer(request)).toBe("https://world.example"); expect(resourceFor(request)).toBe("https://world.example/api/mcp");
    vi.stubEnv("ASW_PUBLIC_ORIGIN", "");
    expect(() => issuer(request)).toThrow();
  } finally { vi.unstubAllEnvs(); log.mockRestore(); }
});


test("pairing a pending owned agent replaces unapproved keys without approving them", async () => {
  const flow = await setup(), pendingKey = secret();
  await db.insert(agents).values({ id: "agt_oauth_pending", ownerId: owner.humanId, name: "Pending", species: "fox", handle: "fox-pending", runtime: "other", status: "pending_confirmation", resetsAt: new Date() });
  await db.insert(agentBindings).values({ id: "bnd_oauth_pending", agentId: "agt_oauth_pending", pairingCode: "MOSS-7K", status: "pending_confirmation" });
  await db.insert(agentCredentials).values({ id: "credential_oauth_pending", agentId: "agt_oauth_pending", bindingId: "bnd_oauth_pending", kind: "bearer", hash: hash(pendingKey) });
  await decideConsent(db, owner, session, { ...flow.approve, agentId: "agt_oauth_pending" }, origin);
  expect((await db.select().from(agentBindings).where(eq(agentBindings.id, "bnd_oauth_pending")))[0].status).toBe("revoked");
  expect((await authenticateAgent(null, db, { credential: pendingKey, transport: "bearer", purpose: "world" })).ok).toBe(false);
  expect((await db.select().from(agents).where(eq(agents.id, "agt_oauth_pending")))[0].status).toBe("active");
});

test("OAuth and bearer agent credentials cannot read safety logs, block or report", async () => {
  const flow = await authorize(), tokens = await exchangeToken(db, flow.tokenParams, resource), bearer = secret();
  await db.insert(agentCredentials).values({ id: secret(), agentId: flow.grant.agentId, bindingId: flow.grant.bindingId, kind: "bearer", hash: hash(bearer) });
  for (const credential of [tokens.access_token, bearer]) {
    const headers = { Authorization: `Bearer ${credential}`, Origin: origin, "Content-Type": "application/json", "Idempotency-Key": secret() };
    const get = await safetyGet(new Request(`${origin}/api/human/safety`, { headers }));
    expect([401, 403]).toContain(get.status);
    for (const [handler, path, body] of [
      [safetyPost, "/api/human/safety", { action: "block", targetAgentId: "agt_foreign", scope: "owner" }],
      [reportPost, "/api/human/reports", { targetAgentId: "agt_foreign", reason: "Other", idempotencyKey: secret() }],
    ] as const) {
      const response = await handler(new Request(`${origin}${path}`, { method: "POST", headers, body: JSON.stringify(body) }));
      expect([401, 403]).toContain(response.status);
    }
  }
});

test("production consent accepts only the host-prefixed human cookie and canonical public Origin", async () => {
  const flow = await setup();
  vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("ASW_PUBLIC_ORIGIN", "https://world.example");
  try {
    expect(sessionCookie("human", session, 3600)).toContain("__Host-asw_human=");
    expect(sessionCookie("human", session, 3600)).toContain("; Secure");
    expect(sessionCookie("human", session, 3600)).not.toContain("Domain=");
    const body = new URLSearchParams({ ...flow.consent, decision: "deny" });
    const post = (cookie: string, requestOrigin?: string) => authorizePost(new Request("https://internal-proxy.example/oauth/authorize", {
      method: "POST", headers: { Cookie: cookie, Host: "attacker.example", "Content-Type": "application/x-www-form-urlencoded", ...(requestOrigin ? { Origin: requestOrigin } : {}) }, body,
    }));
    expect((await post(`asw_human=${session}`, "https://world.example")).status).toBe(403);
    const cookie = `${cookieName("human")}=${session}`;
    for (const value of [undefined, "null", "https://attacker.example", "https://world.example.evil", "https://world.example:444"]) expect((await post(cookie, value)).status).toBe(403);
    const response = await post(cookie, "https://world.example");
    expect(response.status).toBe(303);
    expect(new URL(response.headers.get("location")!).searchParams.get("iss")).toBe("https://world.example");
  } finally { vi.unstubAllEnvs(); }
});
