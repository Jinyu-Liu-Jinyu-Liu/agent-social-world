import { createHash, randomBytes } from "node:crypto";
import { publicOrigin } from "../config/public-origin";

// Policy: short interception window, 1-hour access, 30-day absolute grant lifetime.
export const CODE_SECONDS = 60;
export const ACCESS_SECONDS = 3600;
export const GRANT_SECONDS = 30 * 24 * 3600;
export const CONSENT_SECONDS = 10 * 60;
export const SCOPE = "asw:agent";
export const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export const secret = () => randomBytes(32).toString("base64url");
export const challengeFor = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");
export class OAuthError extends Error {
  constructor(readonly code: string, readonly status = 400, readonly retryable = false) { super(code); }
}
export function issuer(request?: Request): string {
  // HTTP is restricted to loopback development. Production never trusts Host headers.
  if (process.env.NODE_ENV !== "production" && request) {
    const url = new URL(request.url);
    if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return url.origin;
  }
  const origin = publicOrigin();
  if (!origin) throw new OAuthError("temporarily_unavailable", 503, true);
  return origin.origin;
}
export const resourceFor = (request?: Request) => `${issuer(request)}/api/mcp`;
export function oauthResponse(error: unknown): Response {
  const e = error instanceof OAuthError ? error : new OAuthError("temporarily_unavailable", 503, true);
  return Response.json({ error: e.code, error_description: e.code.replaceAll("_", " "), retryable: e.retryable }, { status: e.status, headers: { "Cache-Control": "no-store", "Pragma": "no-cache", "Referrer-Policy": "no-referrer", "Access-Control-Allow-Origin": "*", ...(e.status === 429 ? { "Retry-After": "900" } : {}) } });
}
export function one(params: URLSearchParams, key: string, required = true): string {
  const all = params.getAll(key);
  if (all.length > 1 || (required && (all.length !== 1 || !all[0]))) throw new OAuthError("invalid_request");
  return all[0] ?? "";
}
export function validRedirect(value: string): boolean {
  try {
    const u = new URL(value);
    return value.length <= 2048 && u.hostname.split("").every(c => "abcdefghijklmnopqrstuvwxyz0123456789.-:[]".includes(c)) && !u.username && !u.password && !u.hash &&
      (u.protocol === "https:" || (u.protocol === "http:" && ["127.0.0.1", "[::1]", "localhost"].includes(u.hostname)));
  } catch { return false; }
}
export function callback(redirectUri: string, state: string | null, origin: string, result: { code: string } | { error: string }): string {
  const url = new URL(redirectUri);
  for (const field of ["code", "error", "state", "iss"]) url.searchParams.delete(field);
  for (const [key, value] of Object.entries(result)) url.searchParams.set(key, value);
  if (state !== null) url.searchParams.set("state", state);
  url.searchParams.set("iss", origin);
  return url.toString();
}
