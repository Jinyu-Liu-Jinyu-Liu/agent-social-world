import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { verifyIdToken, exchange } from "./index";

const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
const rotated = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...pair.publicKey.export({ format: "jwk" }), kid: "original", use: "sig", alg: "RS256" };
const tenant = "12345678-1234-1234-1234-123456789abc";
const google = { issuer: "https://accounts.google.com", authorization_endpoint: "https://accounts.google.com/auth", token_endpoint: "https://oauth2.googleapis.com/token", jwks_uri: "https://www.googleapis.com/oauth2/v3/certs" };
let sequence = 0;
let config: typeof google;
const fetcher = vi.fn();
const encode = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
function token(overrides: Record<string, unknown> = {}, headers: Record<string, unknown> = {}, key = pair.privateKey) {
 const now = Math.floor(Date.now() / 1000);
 const header = encode({ alg: "RS256", kid: jwk.kid, ...headers });
 const body = encode({ iss: config.issuer, aud: "client", sub: "subject", nonce: "nonce", iat: now - 1, exp: now + 300, ...overrides });
 return `${header}.${body}.${sign("RSA-SHA256", Buffer.from(`${header}.${body}`), key).toString("base64url")}`;
}
beforeEach(() => {
 config = { ...google, jwks_uri: `${google.jwks_uri}?test=${sequence++}` };
 fetcher.mockReset().mockImplementation(async () => Response.json({ keys: [jwk] }));
 vi.stubGlobal("fetch", fetcher);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

test("rejects a conflicting azp even with a single matching audience", async () => {
 await expect(verifyIdToken(token({ azp: "other-client" }), "google", "nonce", config, "client")).rejects.toThrow("authorized party");
 await expect(verifyIdToken(token({ azp: "client" }), "google", "nonce", config, "client")).resolves.toHaveProperty("sub", "subject");
});

test.each([
 { iss: "https://attacker.example" }, { aud: "other-client" }, { aud: ["client", "other-client"] },
 { aud: ["client", "other-client"], azp: "other-client" }, { exp: 0 }, { exp: "9999999999" },
 { iat: "0" }, { iat: 9999999999 }, { iat: 0 }, { nonce: "wrong" }, { sub: "" },
 { nbf: "0" }, { nbf: 9999999999 },
])("rejects invalid signed ID claims %j", async claims => {
 await expect(verifyIdToken(token(claims), "google", "nonce", config, "client")).rejects.toThrow();
});

test("checks signature, algorithm and key purpose; no token-controlled JWKS URL", async () => {
 await expect(verifyIdToken(token({}, {}, rotated.privateKey), "google", "nonce", config, "client")).rejects.toThrow("signature");
 await expect(verifyIdToken(token({}, { alg: "none" }), "google", "nonce", config, "client")).rejects.toThrow("header");
 config.jwks_uri += "-purpose";
 fetcher.mockResolvedValue(Response.json({ keys: [{ ...jwk, use: "enc" }] }));
 await expect(verifyIdToken(token(), "google", "nonce", config, "client")).rejects.toThrow("key");
 expect(fetcher.mock.calls.every(([url]) => String(url).startsWith(google.jwks_uri))).toBe(true);
});

test("caches keys, refreshes an unknown kid for rotation and rejects an absent kid", async () => {
 await verifyIdToken(token(), "google", "nonce", config, "client");
 await verifyIdToken(token(), "google", "nonce", config, "client");
 expect(fetcher).toHaveBeenCalledTimes(1);
 const next = { ...rotated.publicKey.export({ format: "jwk" }), kid: "rotated", alg: "RS256", use: "sig" };
 fetcher.mockImplementation(async () => Response.json({ keys: [jwk, next] }));
 await expect(verifyIdToken(token({}, { kid: "rotated" }, rotated.privateKey), "google", "nonce", config, "client")).resolves.toHaveProperty("sub", "subject");
 expect(fetcher).toHaveBeenCalledTimes(2);
 await expect(verifyIdToken(token({}, { kid: "missing" }), "google", "nonce", config, "client")).rejects.toThrow("key");
});

test("Microsoft tenant issuer and signing-key issuer must both match", async () => {
 config = { ...config, issuer: "https://login.microsoftonline.com/{tenantid}/v2.0" };
 const issuer = config.issuer.replace("{tenantid}", tenant);
 fetcher.mockImplementation(async () => Response.json({ keys: [{ ...jwk, issuer: config.issuer }] }));
 await expect(verifyIdToken(token({ tid: tenant, iss: issuer }), "microsoft", "nonce", config, "client")).resolves.toHaveProperty("tid", tenant);
 await expect(verifyIdToken(token({ tid: tenant, iss: "https://attacker.example" }), "microsoft", "nonce", config, "client")).rejects.toThrow("issuer");
 await expect(verifyIdToken(token({ tid: "not-a-tenant", iss: issuer }), "microsoft", "nonce", config, "client")).rejects.toThrow("tenant");
 config.jwks_uri += "-foreign-tenant";
 fetcher.mockImplementation(async () => Response.json({ keys: [{ ...jwk, issuer: "https://login.microsoftonline.com/other/v2.0" }] }));
 await expect(verifyIdToken(token({ tid: tenant, iss: issuer }), "microsoft", "nonce", config, "client")).rejects.toThrow("issuer");
});

test("GitHub uses the stable user ID and only primary verified email; tokens are not returned", async () => {
 vi.stubEnv("ASW_GITHUB_CLIENT_ID", "test-client"); vi.stubEnv("ASW_GITHUB_CLIENT_SECRET", "test-secret");
 let verified = false;
 fetcher.mockImplementation(async (url: string, init?: RequestInit) => {
  if (url.endsWith("/access_token")) {
   expect(new URLSearchParams(String(init?.body)).get("code_verifier")).toBe("verifier");
   return Response.json({ access_token: "test-provider-token" });
  }
  expect(new Headers(init?.headers).get("authorization")).toBe("Bearer test-provider-token");
  return Response.json(url.includes("/emails") ? [{ primary: true, verified, email: "person@example.test" }, { primary: false, verified: true, email: "other@example.test" }] : { id: 42, login: "person" });
 });
 await expect(exchange("github", "code", "verifier", "nonce", "https://world.example/callback")).rejects.toThrow("unverified email");
 verified = true;
 await expect(exchange("github", "code", "verifier", "nonce", "https://world.example/callback")).resolves.toEqual({ provider: "github", subject: "42", email: "person@example.test", name: "person" });
});
