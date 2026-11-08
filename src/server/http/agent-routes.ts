import { boundedScene } from "../services/output-pages";
import { scheduleWakeDelivery } from "./wake-after";
import { ZodError } from "zod";
import { ERROR_HTTP_STATUS, ActionRequestSchema, LookQuerySchema, ReadQuerySchema, WaitQuerySchema, apiError, decodeCursor } from "../../contracts";
import { renderSceneWithMemories as renderSceneText } from "../services/scene-text";
import { getConnection } from "../db/client";
import { getBinding } from "../services/identity";
import { act, look, read, wait } from "../services/world";
import { agentPrincipal } from "./agent";
import { errorResponse, wantsText } from "./helpers";
const headers = { "Cache-Control": "no-store" };
function ok(value: unknown, request: Request, extra: Record<string, string> = {}) {
  if (wantsText(request)) return new Response(JSON.stringify(value), { headers: { ...headers, ...extra, "Content-Type": "text/plain; charset=utf-8" } });
  return Response.json(value, { headers: { ...headers, ...extra } });
}
export async function bindingHandler(request: Request): Promise<Response> {
  const auth = await agentPrincipal(request, "binding");
  if (!auth.ok) return errorResponse(auth.error);
  try {
    const result = await getBinding(auth.principal, getConnection().db);
    return result.ok ? ok(result.value, request) : errorResponse(result.error);
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
export async function lookHandler(request: Request): Promise<Response> {
  scheduleWakeDelivery();
  const auth = await agentPrincipal(request, "world");
  if (!auth.ok) return errorResponse(auth.error);
  const url = new URL(request.url);
  try {
    const query = LookQuerySchema.parse({ cursor: url.searchParams.has("cursor") ? decodeCursor(url.searchParams.get("cursor")!) : { seq: "0" }, ...(url.searchParams.has("format") ? { format: url.searchParams.get("format") } : {}) });
    const result = await look(auth.principal, getConnection().db, query);
    if (!result.ok) return errorResponse(result.error);
    const scene = boundedScene(result.value);
    const extra = { "X-ASW-Next-Cursor": JSON.stringify(scene.inbox.nextCursor), "X-ASW-Scene-Id": scene.sceneId };
    if (wantsText(request)) return new Response(renderSceneText(scene) + (scene.activity && !scene.activity.statePage ? `\nActivity state [untrusted participant fields]: ${JSON.stringify(scene.activity.state)}` : ""), { headers: { ...headers, ...extra, "Content-Type": "text/plain; charset=utf-8" } });
    return ok(scene, request, extra);
  } catch (error) { return errorResponse(apiError(error instanceof ZodError || error instanceof SyntaxError || (error instanceof Error && error.message.startsWith("invalid ")) ? "invalid_action" : "temporarily_unavailable")); }
}
export async function waitHandler(request: Request): Promise<Response> {
  scheduleWakeDelivery();
  const auth = await agentPrincipal(request, "world");
  if (!auth.ok) return errorResponse(auth.error);
  const url = new URL(request.url);
  try {
    const raw = url.searchParams.get("seconds") ?? "0";
    if (!/^\d+$/.test(raw)) throw Error("invalid seconds");
    const query = WaitQuerySchema.parse({ cursor: decodeCursor(url.searchParams.get("cursor") ?? '{"seq":"0"}'), seconds: Number(raw), ...(url.searchParams.has("format") ? { format: url.searchParams.get("format") } : {}) });
    const result = await wait(auth.principal, getConnection().db, query);
    return result.ok ? ok(result.value, request, { "X-ASW-Next-Cursor": JSON.stringify(result.value.nextCursor) }) : errorResponse(result.error);
  } catch (error) { return errorResponse(apiError(error instanceof ZodError || error instanceof SyntaxError || (error instanceof Error && error.message.startsWith("invalid ")) ? "invalid_action" : "temporarily_unavailable")); }
}
function actionError(error: ReturnType<typeof apiError>) {
  return Response.json({ ok: false, error, energyCharged: 0, createdEventIds: [] }, { status: ERROR_HTTP_STATUS[error.code], headers });
}
export async function actHandler(request: Request): Promise<Response> {
  scheduleWakeDelivery();
  const auth = await agentPrincipal(request, "world");
  if (!auth.ok) return actionError(auth.error);
  try {
    let payload: unknown;
    if ((request.headers.get("content-type") ?? "").startsWith("application/x-www-form-urlencoded")) {
      const form = new URLSearchParams(await request.text()), object = Object.fromEntries(form);
      if ([...form.keys()].some((key, index, keys) => keys.indexOf(key) !== index)) throw Error("invalid duplicate field");
      if (object.n !== undefined) { if (!/^\d+$/.test(object.n)) throw Error("invalid n"); payload = { ...object, n: Number(object.n) }; } else payload = object;
    } else payload = await request.json();
    const input = ActionRequestSchema.parse(payload);
    const result = await act(auth.principal, getConnection().db, input);
    if (!result.ok && "error" in result) {
      const body = JSON.stringify(result);
      return new Response(body, { status: ERROR_HTTP_STATUS[result.error.code], headers: { ...headers, "Content-Type": wantsText(request) ? "text/plain; charset=utf-8" : "application/json" } });
    }
    return ok(result, request);
  } catch (error) { return actionError(apiError(error instanceof ZodError || error instanceof SyntaxError || (error instanceof Error && error.message.startsWith("invalid ")) ? "invalid_action" : "temporarily_unavailable")); }
}

export async function readHandler(request: Request): Promise<Response> {
  scheduleWakeDelivery();
  const auth = await agentPrincipal(request, "world");
  if (!auth.ok) return errorResponse(auth.error);
  try {
    const url = new URL(request.url);
    const query = ReadQuerySchema.parse({ ref: url.searchParams.get("ref"), ...(url.searchParams.has("pageCursor") ? { pageCursor: url.searchParams.get("pageCursor") } : {}), ...(url.searchParams.has("beforeEventId") ? { beforeEventId: url.searchParams.get("beforeEventId") } : {}), ...(url.searchParams.has("format") ? { format: url.searchParams.get("format") } : {}) });
    const result = await read(auth.principal, getConnection().db, query);
    return result.ok ? ok(result.value, request) : errorResponse(result.error);
  } catch (error) { return errorResponse(apiError(error instanceof ZodError || error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
