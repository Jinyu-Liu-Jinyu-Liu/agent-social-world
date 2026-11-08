import { setDefaultResultOrder } from "node:dns";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:net";
import { createServer as createHttpServer } from "node:http";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import assert from "node:assert/strict";


setDefaultResultOrder("ipv4first");
const port = process.env.ASW_E2E_PORT ?? "3900";
assert.equal(port, "3900", "OAuth e2e is restricted to port 3900");
const origin = `http://localhost:${port}`, resource = `${origin}/api/mcp`, run = promisify(execFile);
await mkdir(".e2e", { recursive: true }); await writeFile(".e2e/.gitignore", "*\n");
const dir = await mkdtemp(resolve(".e2e/oauth-"));
const env = { ...process.env, NODE_ENV: "development", PGLITE_DATA_DIR: `${dir}/db`, APP_BASE_URL: `https://localhost:${port}`, NEXT_TELEMETRY_DISABLED: "1" };
delete env.DATABASE_URL; delete env.DATABASE_URL_UNPOOLED; delete env.VERCEL_ENV;
const key = () => `oauth_e2e_${randomUUID()}`;
const lines = ["# W51 scripted OAuth e2e", "", `Run: ${new Date().toISOString()}`, "", "Local scripted client and human in a fresh migrated PGlite database; no external connector platform contacted. Secrets and callback codes omitted.", ""];
const record = text => { console.log(`PASS ${text}`); lines.push(`- PASS ${text}`); };
let server;
let serverErrors = "";
async function discoveryJson(path) {
  const response = await fetch(`${origin}${path}`);
  assert.equal(response.status, 200, `${path}: discovery status`);
  assert((response.headers.get("content-type") ?? "").includes("application/json"), `${path}: discovery content type`);
  return response.json();
}
async function api(path, body, cookie) {
  const response = await fetch(`${origin}${path}`, { method: "POST", headers: { "Content-Type": "application/json", Origin: origin, ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) });
  assert(response.ok, `${path} returned ${response.status}`);
  return { value: await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0] };
}
async function token(body, status = 200) {
  const response = await fetch(`${origin}/oauth/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body) });
  assert.equal(response.status, status, "Token endpoint status"); assert.equal(response.headers.get("cache-control"), "no-store");
  return response.json();
}
async function mcp(access, tool = "asw_look", status = 200) {
  const response = await fetch(resource, { method: "POST", headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: tool, arguments: {} } }) });
  assert.equal(response.status, status, "MCP status");
  if (status !== 200) return;
  const raw = await response.text(), data = raw.split("\n").find(line => line.startsWith("data:"));
  const parsed = JSON.parse(data ? data.slice(5) : raw);
  assert.equal(parsed.result.structuredContent.ok, true, "MCP service result");
  return parsed.result.structuredContent.value;
}
try {
  const probe = createServer();
  await new Promise((resolve, reject) => { probe.once("error", reject); probe.listen(Number(port), "127.0.0.1", resolve); });
  await new Promise(resolve => probe.close(resolve));
  await run(process.execPath, ["scripts/e2e/migrate.mjs"], { env, cwd: process.cwd() }); record("additive migrations applied to fresh isolated database");
  server = spawn(resolve("node_modules/.bin/next"), ["dev", "--hostname", "127.0.0.1", "--port", port], { env, stdio: ["ignore", "pipe", "pipe"] });
  // Do not persist framework request logs; they could contain authorization requests.
  server.stdout.resume(); server.stderr.on("data", chunk => { serverErrors = (serverErrors + chunk.toString().replace(/\?[^\s]*/g, "?[redacted]")).slice(-8000); });
  let ready = false;
  for (let i = 0; i < 90; i++) {
    try { if ((await fetch(`${origin}/api/human/me`)).status === 401) { ready = true; break; } } catch {}
    if (server.exitCode !== null) break;
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  assert(ready, "Owned Next server did not start on 3900");
  const unauthenticated = await fetch(resource, { method: "POST" }); assert.equal(unauthenticated.status, 401);
  assert(unauthenticated.headers.get("www-authenticate").includes("resource_metadata="));
  const metadata = await discoveryJson("/.well-known/oauth-protected-resource"); assert.equal(metadata.resource, resource);
  const pathMetadata = await discoveryJson("/.well-known/oauth-protected-resource/api/mcp"); assert.equal(pathMetadata.resource, resource);
  const authorizationServer = await discoveryJson("/.well-known/oauth-authorization-server"); assert.equal(authorizationServer.issuer, origin);
  assert.deepEqual(authorizationServer.code_challenge_methods_supported, ["S256"]); record("RFC 9728 discovery (root and resource path), RFC 8414 metadata and MCP challenge");
  const owner = await api("/api/human/signup", { email: `oauth-${randomUUID()}@example.test`, password: randomBytes(24).toString("base64url"), publicName: "OAuth Human", location: { lat: 35.99, lng: -78.9, label: "Durham, United States", country: "United States", timezone: "America/New_York" }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key() }); assert(owner.cookie);
  const redirectUri = "https://scripted-client.example/callback";
  const registration = await fetch(authorizationServer.registration_endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_name: "Scripted OAuth client", redirect_uris: [redirectUri], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] }) });
  assert.equal(registration.status, 201); const client = await registration.json(); record("human session and public dynamic client registration");
  async function consent(agentId = "", decision = "approve") {
    const verifier = randomBytes(32).toString("base64url"), state = randomBytes(32).toString("base64url");
    const params = new URLSearchParams({ client_id: client.client_id, redirect_uri: redirectUri, response_type: "code", code_challenge_method: "S256", code_challenge: createHash("sha256").update(verifier).digest("base64url"), resource, state });
    const url = `${authorizationServer.authorization_endpoint}?${params}`;
    const unsigned = await fetch(url, { redirect: "manual" }); assert.equal(unsigned.status, 303); assert(unsigned.headers.get("location").startsWith("/signin?next="));
    const response = await fetch(url, { headers: { Cookie: owner.cookie } }); assert.equal(response.status, 200); const html = await response.text();
    assert(html.includes("Approve is your pairing approval")); assert(html.includes("Deny"));
    assert(response.headers.get("content-security-policy").includes("form-action 'self' https://scripted-client.example;"));
    const requestId = /name="requestId" value="([^"]+)"/.exec(html)?.[1], csrf = /name="csrf" value="([^"]+)"/.exec(html)?.[1]; assert(requestId && csrf);
    const body = new URLSearchParams({ requestId, csrf, agentId, decision, name: "OAuth Fox", species: "fox" });
    const bad = new URLSearchParams(body); bad.set("csrf", "invalid");
    const rejected = await fetch(authorizationServer.authorization_endpoint, { method: "POST", headers: { Cookie: owner.cookie, Origin: origin, "Content-Type": "application/x-www-form-urlencoded" }, body: bad, redirect: "manual" }); assert.equal(rejected.status, 403);
    const accepted = await fetch(authorizationServer.authorization_endpoint, { method: "POST", headers: { Cookie: owner.cookie, Origin: origin, "Content-Type": "application/x-www-form-urlencoded" }, body, redirect: "manual" }); assert.equal(accepted.status, 303);
    const callback = new URL(accepted.headers.get("location")); assert.equal(callback.origin, new URL(redirectUri).origin); assert.equal(callback.searchParams.get("state"), state); assert.equal(callback.searchParams.get("iss"), origin);
    if (decision === "deny") { assert.equal(callback.searchParams.get("error"), "access_denied"); assert(!callback.searchParams.has("code")); return; }
    assert(!callback.searchParams.has("access_token") && !callback.searchParams.has("refresh_token"));
    return { grant_type: "authorization_code", client_id: client.client_id, redirect_uri: redirectUri, code: callback.searchParams.get("code"), code_verifier: verifier, resource };
  }
  // Submit the actual form in Chromium; a scripted Origin header masks browser policy bugs.
  let callbackReferer;
  const callbackServer = createHttpServer((request, response) => {
    callbackReferer = request.headers.referer;
    response.end("Callback captured");
  });
  await new Promise(resolve => callbackServer.listen(0, "127.0.0.1", resolve));
  const browserRedirect = `http://127.0.0.1:${callbackServer.address().port}/callback`;
  const browserRegistration = await fetch(authorizationServer.registration_endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_name: "Browser OAuth client", redirect_uris: [browserRedirect] }) });
  assert.equal(browserRegistration.status, 201);
  const browserClient = await browserRegistration.json();
  process.env.PLAYWRIGHT_BROWSERS_PATH = resolve(".e2e/browsers");
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch({ channel: "chromium", headless: true, args: ["--disable-gpu", "--disable-dev-shm-usage"] });
  try {
    const context = await browser.newContext();
    const [cookieName, ...cookieValue] = owner.cookie.split("=");
    await context.addCookies([{ name: cookieName, value: cookieValue.join("="), url: origin }]);
    const page = await context.newPage();
    const verifier = randomBytes(32).toString("base64url"), state = randomBytes(32).toString("base64url");
    const params = new URLSearchParams({ client_id: browserClient.client_id, redirect_uri: browserRedirect, response_type: "code", code_challenge_method: "S256", code_challenge: createHash("sha256").update(verifier).digest("base64url"), resource, state });
    const document = await page.goto(`${authorizationServer.authorization_endpoint}?${params}`);
    assert.equal(document.status(), 200);
    const responsePromise = page.waitForResponse(response => response.url() === authorizationServer.authorization_endpoint && response.request().method() === "POST");
    await page.getByRole("button", { name: "Approve and connect" }).click();
    const response = await responsePromise;
    assert.equal(response.request().headers().origin, origin);
    assert.equal(response.status(), 303);
    const callback = new URL(response.headers().location);
    assert.equal(`${callback.origin}${callback.pathname}`, browserRedirect);
    assert.equal(callback.searchParams.get("state"), state);
    assert(callback.searchParams.get("code"));
    await page.waitForURL(`${browserRedirect}**`);
    assert.equal(callbackReferer, undefined, "Cross-origin callback must not receive a Referer");
    record("Chromium consent form sends same-origin Origin and redirects with a code without leaking Referer");
  } finally { await browser.close(); await new Promise(resolve => callbackServer.close(resolve)); }
  const grant = await consent();
  assert.equal((await token({ ...grant, code_verifier: randomBytes(32).toString("base64url") }, 400)).error, "invalid_grant");
  assert.equal((await token({ ...grant, redirect_uri: `${redirectUri}/wrong` }, 400)).error, "invalid_grant");
  assert.equal((await token({ ...grant, resource: "https://wrong.example/api/mcp" }, 400)).error, "invalid_target");
  const first = await token(grant); assert(first.access_token && first.refresh_token); assert(first.expires_in <= 3600);
  const scene = await mcp(first.access_token); assert(scene.notices.some(n => n.message.includes("cannot see you yet")));
  const binding = await mcp(first.access_token, "asw_binding_status"); assert.equal(binding.status, "active"); record("S256 code exchange, exact state/issuer, consent pairing and real asw_look; public-card gate preserved");
  const refresh = value => ({ grant_type: "refresh_token", client_id: client.client_id, refresh_token: value, resource });
  const rotated = await token(refresh(first.refresh_token)); assert(rotated.refresh_token !== first.refresh_token, "Refresh token did not rotate");
  await mcp(rotated.access_token);
  assert.equal((await token(refresh(first.refresh_token), 400)).error, "invalid_grant");
  await mcp(rotated.access_token, "asw_look", 401); assert.equal((await token(refresh(rotated.refresh_token), 400)).error, "invalid_grant"); record("refresh rotation, ancestor reuse detection and family revocation");
  const next = await consent(binding.agentId), second = await token(next); await mcp(second.access_token);
  assert.equal((await token(next, 400)).error, "invalid_grant"); await mcp(second.access_token, "asw_look", 401); record("existing owned agent selection and single-use code replay revocation");
  const pausedGrant = await consent(binding.agentId), paused = await token(pausedGrant);
  await api(`/api/human/agents/${binding.agentId}/pause`, { idempotencyKey: key() }, owner.cookie);
  await mcp(paused.access_token, "asw_look", 401);
  await api(`/api/human/agents/${binding.agentId}/resume`, { idempotencyKey: key() }, owner.cookie);
  assert.equal((await token(refresh(paused.refresh_token), 400)).error, "invalid_grant"); record("pause revocation remains effective after resume");
  const revokedGrant = await consent(binding.agentId), revoked = await token(revokedGrant);
  await api(`/api/human/agents/${binding.agentId}/revoke`, { idempotencyKey: key() }, owner.cookie);
  await mcp(revoked.access_token, "asw_look", 401); assert.equal((await token(refresh(revoked.refresh_token), 400)).error, "invalid_grant");
  await consent("", "deny"); record("agent revocation and explicit consent denial");
  record("OAuth e2e complete on port 3900; no real ChatGPT or Claude client verified");
} catch (error) { lines.push(`- FAIL ${error instanceof Error ? error.message : "Unknown failure"}`); process.exitCode = 1; console.error(error instanceof Error ? error.message : "OAuth e2e failed"); if (serverErrors) console.error(serverErrors); }
finally {
  if (server && server.exitCode === null) { const exited = new Promise(resolve => server.once("exit", resolve)); server.kill("SIGTERM"); await exited; }
  await writeFile(`${dir}/report.md`, `${lines.join("\n")}\n`); console.log(`Evidence: ${dir}/report.md`);
}
