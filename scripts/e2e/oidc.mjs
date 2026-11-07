import { spawn, execFileSync } from "node:child_process";
import { mkdir, mkdtemp } from "node:fs/promises";
import { createServer } from "node:net";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:5800";
assert.equal(process.env.ASW_E2E_PORT ?? "5800", "5800");
const probe = createServer(); await new Promise((ok, fail) => { probe.once("error", fail); probe.listen(5800, "127.0.0.1", ok); }); await new Promise(ok => probe.close(ok));
await mkdir(".e2e", { recursive: true });
const dir = await mkdtemp(resolve(".e2e/oidc-"));
const env = { ...process.env, NODE_ENV: "development", PGLITE_DATA_DIR: `${dir}/db`, ASW_PUBLIC_ORIGIN: "https://localhost:5800", ASW_GOOGLE_CLIENT_ID: "fake-client", ASW_GOOGLE_CLIENT_SECRET: "fake-secret", ASW_FAKE_OIDC: "1", NEXT_TELEMETRY_DISABLED: "1" };
delete env.DATABASE_URL; delete env.VERCEL_ENV;
for (const provider of ["GITHUB", "MICROSOFT"]) { delete env[`ASW_${provider}_CLIENT_ID`]; delete env[`ASW_${provider}_CLIENT_SECRET`]; }
execFileSync(process.execPath, ["scripts/e2e/migrate.mjs"], { env, stdio: "pipe" });
env.NODE_OPTIONS = `--import=${resolve("scripts/e2e/oidc-fake.mjs")}`;
const child = spawn(resolve("node_modules/.bin/next"), ["dev", "--hostname", "127.0.0.1", "--port", "5800"], { env, stdio: ["ignore", "pipe", "pipe"] });
let output = ""; child.stdout.on("data", d => { output += d; }); child.stderr.on("data", d => { output += d; });
const cookie = (response, name) => response.headers.getSetCookie().find(v => v.startsWith(`${name}=`))?.split(";")[0] ?? "";
async function start(mode, session = "") {
  const response = await fetch(`${base}/api/auth/google/${session ? "connect" : "start"}`, { redirect: "manual", ...(session ? { method: "POST", headers: { Cookie: session, Origin: base } } : {}) }); assert.equal(response.status, 303);
  const auth = new URL(response.headers.get("location"));
  assert.equal(auth.searchParams.get("code_challenge_method"), "S256");
  const code = Buffer.from(JSON.stringify({ mode, nonce: auth.searchParams.get("nonce"), challenge: auth.searchParams.get("code_challenge") })).toString("base64url");
  return { state: auth.searchParams.get("state"), cookie: [cookie(response, "asw_oauth_state"), session].filter(Boolean).join("; "), code };
}
async function callback(flow, params) {
  return fetch(`${base}/api/auth/google/callback?state=${encodeURIComponent(flow.state)}&${params ?? `code=${flow.code}`}`, { redirect: "manual", headers: { Cookie: flow.cookie } });
}
try {
  let ready = false;
  for (let i = 0; i < 120; i++) { try { const r = await fetch(`${base}/signin`); if (r.ok) { ready = true; break; } } catch {} await new Promise(ok => setTimeout(ok, 500)); }
  assert(ready, `Next did not start: ${output.slice(-1000)}`);
  const page = await (await fetch(`${base}/signin`)).text(); assert(page.includes("/api/auth/google/start")); assert(!page.includes("/api/auth/github/start"));
  const signup = await fetch(`${base}/api/human/signup`, { method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify({ email: "existing@example.test", password: "test-password", publicName: "Existing", location: { lat: 36, lng: -78.9, label: "Durham" }, plazaRangeKm: 5, idempotencyKey: "existing_123" }) }); assert.equal(signup.status, 200); const passwordSession = cookie(signup, "asw_human"); assert(passwordSession);
  const initial = await start("new"), response = await callback(initial);
  assert(response.headers.get("location").endsWith("/auth/onboarding"));
  assert((await callback(initial)).headers.get("location").includes("auth_error=state"));
  const pending = cookie(response, "asw_oauth_pending"); assert(pending);
  const form = new URLSearchParams({ publicName: "Example Person", location: JSON.stringify({ lat: 36, lng: -78.9, label: "Durham" }), plazaRangeKm: "5", timezone: "America/New_York" });
  const create = await fetch(`${base}/api/auth/onboarding`, { method: "POST", headers: { Cookie: pending, Origin: base }, body: form, redirect: "manual" }); const providerSession = cookie(create, "asw_human"); assert(providerSession);
  const providerSettings = await (await fetch(`${base}/settings`, { headers: { Cookie: providerSession } })).text();
  assert(providerSettings.includes("/api/auth/google/connect"));
  const providerId = /name="identityId" value="([0-9a-f-]{36})"/.exec(providerSettings)?.[1]; assert(providerId);
  const refuse = await callback(await start("existing"));
  assert(refuse.headers.get("location").includes("auth_error=existing_password_google")); assert(!cookie(refuse, "asw_human"));
  const refusalPage = await (await fetch(refuse.headers.get("location"))).text();
  assert(refusalPage.includes("An account with this email already exists. Sign in with your password, then connect Google in Settings."));
  const collision = await callback(await start("second")); assert(collision.headers.get("location").includes("auth_error=existing_provider_google")); assert(!cookie(collision, "asw_human"));
  const linked = await callback(await start("existing", passwordSession)); assert(linked.headers.get("location").includes("auth_status=connected"));
  assert(cookie(await callback(await start("existing")), "asw_human"));
  const elsewhere = await callback(await start("existing", providerSession)); assert(elsewhere.headers.get("location").includes("auth_error=linked_elsewhere"));
  const switched = await start("third", passwordSession); switched.cookie = switched.cookie.replace(passwordSession, providerSession);
  assert((await callback(switched)).headers.get("location").includes("auth_error=state"));
  const remove = (session, id) => fetch(`${base}/api/auth/disconnect`, { method: "POST", headers: { Cookie: session, Origin: base }, body: new URLSearchParams({ identityId: id }), redirect: "manual" });
  assert((await remove(providerSession, providerId)).headers.get("location").includes("auth_error=last_method"));
  const passwordSettings = await (await fetch(`${base}/settings`, { headers: { Cookie: passwordSession } })).text();
  const passwordId = /name="identityId" value="([0-9a-f-]{36})"/.exec(passwordSettings)?.[1]; assert(passwordId);
  assert((await remove(passwordSession, passwordId)).headers.get("location").includes("auth_status=disconnected"));
  assert((await callback(await start("cancel"), "error=access_denied")).headers.get("location").includes("auth_error=cancelled"));
  const wrong = await start("wrong"); wrong.state = "wrong"; assert((await callback(wrong)).headers.get("location").includes("auth_error=state"));
  for (const mode of ["nonce", "audience", "expired", "unverified"]) {
    const res = await callback(await start(mode)); assert(res.headers.get("location").includes(mode === "unverified" ? "auth_error=unverified" : "auth_error=failed")); assert(!cookie(res, "asw_human"));
  }
  console.log("PASS Next.js OIDC e2e: onboarding, pre-registration refusal, explicit link, linked-elsewhere refusal, disconnect rules, replay, cancel, state, nonce, audience, expiry, unverified email.");
} finally {
  child.kill("SIGTERM"); await new Promise(ok => { if (child.exitCode !== null) return ok(); child.once("exit", ok); setTimeout(ok, 5000); });
}
