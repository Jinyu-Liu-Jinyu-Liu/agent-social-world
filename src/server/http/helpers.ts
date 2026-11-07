import { publicOrigin } from "../config/public-origin";
import { ERROR_HTTP_STATUS, apiError, type ApiError } from "../../contracts";

export function cookieName(kind: "human" | "agent", production = process.env.NODE_ENV === "production"): string {
  return `${production ? "__Host-" : ""}asw_${kind}`;
}
export function sessionCookie(kind: "human" | "agent", token: string, maxAge: number, production = process.env.NODE_ENV === "production"): string {
  if (!/^[A-Za-z0-9_-]+$/.test(token) || !Number.isSafeInteger(maxAge) || maxAge < 0) throw new Error("Invalid cookie input");
  return `${cookieName(kind, production)}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${production ? "; Secure" : ""}`;
}
/** Cookie writes must originate from this exact scheme, host and port. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const url = new URL(request.url);
    const expected = process.env.NODE_ENV === "production" ? publicOrigin()?.origin : `${url.protocol}//${request.headers.get("host") ?? url.host}`;
    return !!expected && origin === new URL(expected).origin && origin === new URL(origin).origin;
  } catch { return false; }
}
export function getCookie(request: Request, name: string): string | null {
  const matches = (request.headers.get("cookie") ?? "").split(";").map(part => part.trim()).filter(part => part.startsWith(`${name}=`));
  if (matches.length !== 1) return null;
  const value = matches[0].slice(name.length + 1);
  return /^[A-Za-z0-9_-]+$/.test(value) ? value : null;
}
export function safeNext(value: string | null, fallback = "/home"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\x00-\x1f\x7f]/.test(value)) return fallback;
  try { const target = new URL(value, "https://asw.invalid"); return target.origin === "https://asw.invalid" ? `${target.pathname}${target.search}${target.hash}` : fallback; } catch { return fallback; }
}
export function errorResponse(error: ApiError): Response {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (error.retryAfterMs !== undefined) headers.set("Retry-After", String(Math.ceil(error.retryAfterMs / 1000)));
  return Response.json({ error }, { status: ERROR_HTTP_STATUS[error.code], headers });
}
export function originError(): Response { return errorResponse(apiError("forbidden")); }
export function wantsText(request: Request): boolean {
  return new URL(request.url).searchParams.get("format") === "text" || (new URL(request.url).searchParams.get("format") !== "json" && (request.headers.get("accept") ?? "").includes("text/plain"));
}
