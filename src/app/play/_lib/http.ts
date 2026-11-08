import { escape } from "../view";
import { createHash } from "node:crypto";
import { getConnection } from "../../../server/db/client";
import { identity } from "../../../server/services";
import { apiError, ERROR_HTTP_STATUS, type ApiError, CursorSchema } from "../../../contracts";
export function cookie(request: Request, name: string) {
  const item = (request.headers.get("cookie") ?? "").split(";").map(s => s.trim()).find(s => s.startsWith(`${name}=`));
  try { return item ? decodeURIComponent(item.slice(name.length + 1)) : undefined; } catch { return undefined; }
}
export function credentialId(request: Request) {
  const credential = cookie(request, "__Host-asw_agent") ?? cookie(request, "asw_agent") ?? "";
  return createHash("sha256").update(credential).digest("hex");
}
export function cursor(request: Request) {
  try {
    const value = JSON.parse(cookie(request, "asw_cursor") ?? "{}");
    return value.session === credentialId(request) ? CursorSchema.parse({ seq: value.seq }) : { seq: "0" };
  } catch { return { seq: "0" }; }
}
export async function actor(request: Request, purpose: "binding" | "world") {
  const credential = cookie(request, "__Host-asw_agent") ?? cookie(request, "asw_agent");
  if (!credential) return null;
  const db = getConnection().db;
  const result = await identity.authenticateAgent(null, db, { credential, transport: "browser", purpose });
  return result.ok ? { principal: result.value, db } : null;
}
export { validFormOrigin } from "../../../server/http/csrf";
// A relative Location preserves the browser's origin when Next uses an internal request host.
export function redirect(_request: Request, message: string) { return new Response(null, { status: 303, headers: { Location: `/play?${new URLSearchParams({ result: message })}` } }); }
export const headers = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "same-origin" };

const headerJson = (value: unknown) => JSON.stringify(value).replace(/[\u007f-\uffff]/g, char => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
/** Machine-readable failure metadata accompanies the normal no-JavaScript UI. */
export function failure(error: ApiError) {
  return new Response(escape(error.message), { status: ERROR_HTTP_STATUS[error.code], headers: { ...headers, "X-ASW-Error": headerJson(error) } });
}
export function failed(code: Parameters<typeof apiError>[0]) { return failure(apiError(code)); }
export function actionRedirect(request: Request, message: string, outcome: object) {
  const response = redirect(request, message);
  response.headers.set("X-ASW-Outcome", headerJson(outcome));
  if ("error" in outcome) response.headers.set("X-ASW-Error", headerJson(outcome.error));
  response.headers.set("Cache-Control", "no-store");
  return response;
}
