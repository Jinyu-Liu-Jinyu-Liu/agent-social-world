import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createTestDb, getConnection } from "../db/client";
import { humans, oauthIdentities } from "../db/schema";
import { callback, onboard, start } from "./flow";
import { configuredProviders } from "./providers";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const otherPrivateKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "test-key", use: "sig", alg: "RS256" };
const originalFetch = globalThis.fetch;
let nonce = "", challenge = "", mode = "ok", email = "new@example.test", subject = "new-subject";
let server: Server;
const base = "http://127.0.0.1:5800";
const encode = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
function jwt() {
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: "RS256", kid: "test-key" });
  const payload = encode({ iss: "https://accounts.google.com", aud: mode === "audience" ? "wrong" : "fake-client", sub: subject, email, email_verified: mode !== "unverified", name: "Example Person", nonce: mode === "nonce" ? "wrong" : nonce, iat: now - 5, exp: mode === "expired" ? now - 1 : now + 300 });
  return `${header}.${payload}.${sign("RSA-SHA256", Buffer.from(`${header}.${payload}`), mode === "signature" ? otherPrivateKey : privateKey).toString("base64url")}`;
}
beforeAll(async () => {
  vi.stubEnv("ASW_GOOGLE_CLIENT_ID", "fake-client"); vi.stubEnv("ASW_GOOGLE_CLIENT_SECRET", "fake-secret");
  vi.stubEnv("ASW_PUBLIC_ORIGIN", "https://localhost:5800");
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith(base)) return originalFetch(input, init);
    if (url === "https://accounts.google.com/.well-known/openid-configuration") return Response.json({ issuer: "https://accounts.google.com", authorization_endpoint: "https://accounts.google.com/o/oauth2/v2/auth", token_endpoint: "https://oauth2.googleapis.com/token", jwks_uri: "https://www.googleapis.com/oauth2/v3/certs" });
    if (url === "https://www.googleapis.com/oauth2/v3/certs") return Response.json({ keys: [jwk] });
    if (url === "https://oauth2.googleapis.com/token") {
      const body = new URLSearchParams(String(init?.body));
      expect(createHash("sha256").update(body.get("code_verifier") ?? "").digest("base64url")).toBe(challenge);
      expect(body.get("redirect_uri")).toBe("https://localhost:5800/api/auth/google/callback");
      return Response.json({ id_token: jwt() });
    }
    throw Error("Unexpected network request");
  });
  await migrate(getConnection().db as ReturnType<typeof createTestDb>["db"], { migrationsFolder: "./src/server/db/migrations" });
  server = createServer(async (req, res) => {
    try {
      const chunks: Buffer[] = []; for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const url = new URL(req.url ?? "/", base), body = Buffer.concat(chunks);
      const request = new Request(url, { method: req.method, headers: req.headers as HeadersInit, ...(body.length ? { body } : {}) });
      const response = url.pathname.endsWith("/start") ? await start(request, "google") : url.pathname.endsWith("/callback") ? await callback(request, "google") : await onboard(request);
      res.statusCode = response.status;
      response.headers.forEach((value, key) => { if (key !== "set-cookie") res.setHeader(key, value); });
      res.setHeader("set-cookie", response.headers.getSetCookie()); res.end(Buffer.from(await response.arrayBuffer()));
    } catch { res.statusCode = 500; res.end(); }
  });
  server.listen(5800, "127.0.0.1"); await once(server, "listening");
});
afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); await getConnection().close(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const cookieValue = (r: Response, name: string) => r.headers.getSetCookie().find(c => c.startsWith(`${name}=`))?.split(";")[0] ?? "";
async function begin(next = "/home") {
  const result = await fetch(`${base}/api/auth/google/start?next=${encodeURIComponent(next)}`, { redirect: "manual" });
  expect(result.status).toBe(303);
  const auth = new URL(result.headers.get("location")!); nonce = auth.searchParams.get("nonce")!; challenge = auth.searchParams.get("code_challenge")!;
  expect(auth.searchParams.get("code_challenge_method")).toBe("S256");
  return { state: auth.searchParams.get("state")!, cookie: cookieValue(result, "asw_oauth_state") };
}
async function finish(data: { state: string; cookie: string }, suffix = "code=fake-code") {
  return fetch(`${base}/api/auth/google/callback?state=${data.state}&${suffix}`, { redirect: "manual", headers: { Cookie: data.cookie } });
}
test("fake OIDC over port 5800: onboarding, linked sign-in, and one-time state", async () => {
  mode = "ok"; const first = await begin("//evil.example"); const response = await finish(first);
  expect(response.headers.get("location")).toBe(`${base}/auth/onboarding`);
  expect((await finish(first)).headers.get("location")).toContain("auth_error=state");
  const pending = cookieValue(response, "asw_oauth_pending"); expect(pending).toBeTruthy();
  const fields = new URLSearchParams({ publicName: "Example Person", location: JSON.stringify({ lat: 36, lng: -78.9, label: "Durham" }), plazaRangeKm: "5", timezone: "America/New_York" });
  const created = await fetch(`${base}/api/auth/onboarding`, { method: "POST", headers: { Cookie: pending, Origin: base }, body: fields, redirect: "manual" });
  expect(created.status).toBe(303); expect(created.headers.get("location")).toBe(`${base}/home`); expect(cookieValue(created, "asw_human")).toBeTruthy();
  expect((await getConnection().db.select().from(oauthIdentities))).toHaveLength(1);
  const second = await finish(await begin()); expect(second.headers.get("location")).toBe(`${base}/home`); expect(cookieValue(second, "asw_human")).toBeTruthy();
});
test("verified email links existing account", async () => {
  email = "existing@example.test"; subject = "other-subject"; mode = "ok";
  await getConnection().db.insert(humans).values({ id: "hum_existing", email, passwordHash: "unused", publicName: "Existing", latitude: 36, longitude: -78.9, placeLabel: "Durham", plazaRangeKm: 5 });
  const response = await finish(await begin()); expect(cookieValue(response, "asw_human")).toBeTruthy();
  expect((await getConnection().db.select().from(oauthIdentities)).find(v => v.subject === subject)?.humanId).toBe("hum_existing");
});
test("cancel, mismatched state, nonce, audience, expiry, and unverified email fail closed", async () => {
  const cancelled = await finish(await begin(), "error=access_denied"); expect(cancelled.headers.get("location")).toContain("auth_error=cancelled");
  const wrong = await begin(); expect((await finish({ ...wrong, state: "wrong" })).headers.get("location")).toContain("auth_error=state");
  for (const value of ["nonce", "audience", "expired", "unverified", "signature"]) {
    mode = value; const result = await finish(await begin());
    expect(result.headers.get("location")).toContain(value === "unverified" ? "auth_error=unverified" : "auth_error=failed");
    expect(cookieValue(result, "asw_human")).toBe("");
  }
});
test("provider buttons are configured only with both variables", () => {
  vi.stubEnv("ASW_GOOGLE_CLIENT_SECRET", ""); expect(configuredProviders()).not.toContain("google");
  vi.stubEnv("ASW_GOOGLE_CLIENT_SECRET", "fake-secret"); expect(configuredProviders()).toContain("google");
});
