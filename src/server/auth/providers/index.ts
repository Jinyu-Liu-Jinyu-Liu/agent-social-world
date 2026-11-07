import { createHash, createPublicKey, verify, type JsonWebKey } from "node:crypto";

type Provider = "google" | "github" | "microsoft";
export type Identity = { provider: Provider; subject: string; email: string; name: string };
export function configuredProviders(): Provider[] {
  return (["google", "github", "microsoft"] as const).filter(p => !!credentials(p));
}
export function credentials(provider: string): { id: string; secret: string } | null {
  if (!["google", "github", "microsoft"].includes(provider)) return null;
  const name = provider.toUpperCase(), id = process.env[`ASW_${name}_CLIENT_ID`], secret = process.env[`ASW_${name}_CLIENT_SECRET`];
  return id && secret ? { id, secret } : null;
}
export function isProvider(value: string): value is Provider { return ["google", "github", "microsoft"].includes(value); }
const discoveryUrls: Record<Exclude<Provider, "github">, string> = {
  google: "https://accounts.google.com/.well-known/openid-configuration",
  microsoft: "https://login.microsoftonline.com/common/v2.0/.well-known/openid-configuration",
};
type Discovery = { issuer: string; authorization_endpoint: string; token_endpoint: string; jwks_uri: string };
type Jwk = JsonWebKey & { kid?: string; alg?: string; use?: string; issuer?: string };
const cache = new Map<string, { until: number; value: unknown }>();
async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000), redirect: "error" });
  if (!response.ok) throw Error("provider unavailable");
  return response.json();
}
async function cached(url: string, refresh = false): Promise<unknown> {
  const old = cache.get(url); if (!refresh && old && old.until > Date.now()) return old.value;
  const value = await getJson(url); cache.set(url, { value, until: Date.now() + 60 * 60 * 1000 }); return value;
}
function allowedUrl(value: unknown, hosts: string[]): value is string {
  if (typeof value !== "string") return false;
  try { const u = new URL(value); return u.protocol === "https:" && hosts.includes(u.hostname) && !u.username && !u.password && !u.port; } catch { return false; }
}
async function discovery(provider: Exclude<Provider, "github">): Promise<Discovery> {
  const data = await cached(discoveryUrls[provider]) as Discovery;
  const hosts = provider === "google" ? ["accounts.google.com", "oauth2.googleapis.com", "www.googleapis.com"] : ["login.microsoftonline.com"];
  if (!data || typeof data.issuer !== "string" || !allowedUrl(data.authorization_endpoint, hosts) || !allowedUrl(data.token_endpoint, hosts) || !allowedUrl(data.jwks_uri, hosts)) throw Error("invalid discovery");
  const issuer = provider === "google" ? "https://accounts.google.com" : "https://login.microsoftonline.com/{tenantid}/v2.0";
  if (data.issuer !== issuer) throw Error("invalid issuer");
  return data;
}
export async function authorizationUrl(provider: Provider, redirectUri: string, state: string, nonce: string, verifier: string): Promise<string> {
  const cred = credentials(provider); if (!cred) throw Error("provider disabled");
  const base = provider === "github" ? "https://github.com/login/oauth/authorize" : (await discovery(provider)).authorization_endpoint;
  const url = new URL(base); const params = { client_id: cred.id, redirect_uri: redirectUri, response_type: "code", scope: provider === "github" ? "read:user user:email" : "openid profile email", state, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" };
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  if (provider !== "github") url.searchParams.set("nonce", nonce);
  return url.toString();
}
function decodePart(part: string): Record<string, unknown> {
  if (!/^[A-Za-z0-9_-]+$/.test(part)) throw Error("invalid token");
  const obj: unknown = JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw Error("invalid token");
  return obj as Record<string, unknown>;
}
export async function verifyIdToken(token: string, provider: Exclude<Provider, "github">, nonce: string, config: Discovery, clientId: string): Promise<Record<string, unknown>> {
  const parts = token.split("."); if (parts.length !== 3 || token.length > 20000) throw Error("invalid token");
  const header = decodePart(parts[0]), claims = decodePart(parts[1]);
  if (header.alg !== "RS256" || typeof header.kid !== "string" || !/^[A-Za-z0-9_-]+$/.test(parts[2])) throw Error("invalid token header");
  const getKeys = async (refresh: boolean) => { const data = await cached(config.jwks_uri, refresh) as { keys?: Jwk[] }; return Array.isArray(data?.keys) ? data.keys : []; };
  let key = (await getKeys(false)).find(k => k.kid === header.kid);
  if (!key) key = (await getKeys(true)).find(k => k.kid === header.kid);
  if (!key || key.kty !== "RSA" || (key.use && key.use !== "sig") || (key.alg && key.alg !== "RS256")) throw Error("invalid key");
  const now = Math.floor(Date.now() / 1000);
  if (provider === "microsoft") {
    if (typeof claims.tid !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(claims.tid)) throw Error("invalid tenant");
    const issuer = config.issuer.replace("{tenantid}", claims.tid);
    if (claims.iss !== issuer || (key.issuer !== config.issuer && key.issuer !== issuer)) throw Error("invalid issuer");
  } else if (claims.iss !== config.issuer) throw Error("invalid issuer");
  const aud = claims.aud;
  if (!(aud === clientId || (Array.isArray(aud) && aud.includes(clientId) && claims.azp === clientId))) throw Error("invalid audience");
  if (claims.azp !== undefined && claims.azp !== clientId) throw Error("invalid authorized party");
  if (typeof claims.exp !== "number" || !Number.isFinite(claims.exp) || claims.exp <= now || typeof claims.iat !== "number" || !Number.isFinite(claims.iat) || claims.iat > now + 60 || claims.iat < now - 86400 || (claims.nbf !== undefined && (typeof claims.nbf !== "number" || !Number.isFinite(claims.nbf) || claims.nbf > now + 60)) || claims.nonce !== nonce || typeof claims.sub !== "string" || !claims.sub) throw Error("invalid claims");
  if (!verify("RSA-SHA256", Buffer.from(`${parts[0]}.${parts[1]}`), createPublicKey({ key, format: "jwk" }), Buffer.from(parts[2], "base64url"))) throw Error("invalid signature");
  return claims;
}
export async function exchange(provider: Provider, code: string, verifier: string, nonce: string, redirectUri: string): Promise<Identity> {
  const cred = credentials(provider); if (!cred) throw Error("provider disabled");
  const config = provider === "github" ? null : await discovery(provider);
  const endpoint = config?.token_endpoint ?? "https://github.com/login/oauth/access_token";
  const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body: new URLSearchParams({ client_id: cred.id, client_secret: cred.secret, code, code_verifier: verifier, redirect_uri: redirectUri, grant_type: "authorization_code" }), cache: "no-store", signal: AbortSignal.timeout(10000), redirect: "error" });
  if (!response.ok) throw Error("exchange failed");
  const tokens = await response.json() as { id_token?: string; access_token?: string };
  let subject: string, email: unknown, name: unknown;
  if (provider === "github") {
    if (typeof tokens.access_token !== "string") throw Error("exchange failed");
    const headers = { Authorization: `Bearer ${tokens.access_token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "Agent-Social-World" };
    const fetchGithub = async (url: string) => { const r = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(10000), redirect: "error" }); if (!r.ok) throw Error("provider unavailable"); return r.json(); };
    const [profile, emails] = await Promise.all([fetchGithub("https://api.github.com/user"), fetchGithub("https://api.github.com/user/emails?per_page=100")]);
    if (!Number.isSafeInteger(profile.id) || profile.id <= 0 || !Array.isArray(emails)) throw Error("invalid profile");
    subject = String(profile.id); email = emails.find(e => e.primary === true && e.verified === true)?.email; name = profile.name || profile.login;
  } else {
    if (typeof tokens.id_token !== "string" || !config) throw Error("invalid token");
    const claims = await verifyIdToken(tokens.id_token, provider, nonce, config, cred.id);
    subject = provider === "microsoft" ? `${claims.tid}:${claims.sub}` : String(claims.sub);
    email = provider === "google" ? (claims.email_verified === true ? claims.email : undefined) : claims.verified_primary_email;
    name = claims.name;
  }
  if (typeof email !== "string" || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error("unverified email");
  return { provider, subject, email: email.trim().toLowerCase(), name: typeof name === "string" ? name.slice(0, 60) : "" };
}
