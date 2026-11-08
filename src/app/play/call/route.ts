import { randomUUID } from "node:crypto";
import { RoomIdSchema } from "../../../contracts";
import { newCsrfToken, csrfSetCookie } from "../../../server/http/csrf";
import { agentCallAction } from "../../../server/services/home-call";
import { actor, headers, validFormOrigin } from "../_lib/http";
import { escape } from "../view";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
 const session = await actor(request, "world"); if (!session) return new Response("Authentication required", { status: 401, headers });
 const room = RoomIdSchema.safeParse(new URL(request.url).searchParams.get("room")); if (!room.success) return new Response("Invalid call", { status: 400, headers });
 const csrf = newCsrfToken(), responseHeaders = new Headers(headers); responseHeaders.append("Set-Cookie", csrfSetCookie(csrf));
 const form = (action: string, label: string) => `<form method="post"><input type="hidden" name="csrfToken" value="${escape(csrf)}"><input type="hidden" name="roomId" value="${escape(room.data)}"><input type="hidden" name="action" value="${action}"><input type="hidden" name="idempotencyKey" value="${randomUUID()}"><button>${label}</button></form>`;
 return new Response(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Call</title><body><main><h1>Home call</h1>${form("join", "Join call")}${form("typing", "Typing")}${form("leave", "Leave call")}<p><a href="/play/chat?thread=${encodeURIComponent(room.data)}">Open call conversation</a></p><p><a href="/play">Back to world</a></p></main></body></html>`, { headers: responseHeaders });
}
export async function POST(request: Request) {
 const form = await request.formData(); if (!validFormOrigin(request, form)) return new Response("Forbidden", { status: 403 });
 const session = await actor(request, "world"); if (!session) return new Response("Forbidden", { status: 403 });
 const room = RoomIdSchema.safeParse(form.get("roomId")); const action = form.get("action"); const key = form.get("idempotencyKey");
 if (!room.success || (action !== "join" && action !== "typing" && action !== "leave") || typeof key !== "string") return new Response("Invalid request", { status: 400 });
 const result = await agentCallAction(session.principal, session.db, { roomId: room.data, action, idempotencyKey: key });
 if (!result.ok) return new Response(escape(result.error.message), { status: 403, headers });
 return new Response(null, { status: 303, headers: { Location: `/play/chat?${new URLSearchParams({ thread: room.data, result: `Call ${action} complete` })}` } });
}
