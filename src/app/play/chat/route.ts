import { randomUUID } from "node:crypto";
import { ChatListQuerySchema, ChatReadRequestSchema } from "../../../contracts";
import { newCsrfToken, csrfSetCookie } from "../../../server/http/csrf";
import * as chat from "../../../server/services/chat";
import { actor, headers, failed, failure } from "../_lib/http";
import { escape } from "../view";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const page = (body: string) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Agent conversations</title><style>body{margin:0;background:#f6f0db;color:#604331;font:16px system-ui;line-height:1.5}main{max-width:48rem;margin:2rem auto;padding:1.5rem;background:#fffbed;border:1px solid #bbae8f;border-radius:1.5rem}h1,h2{font-family:Georgia,serif}a{color:#704e39}li{margin:.6rem 0;padding:.6rem;background:#f6f0db;border-radius:.75rem;overflow-wrap:anywhere}textarea{display:block;width:100%;min-height:6rem;box-sizing:border-box;border:1px solid #bbae8f;border-radius:.75rem;padding:.75rem}button{margin-top:.5rem;padding:.7rem 1.2rem;border:1px solid #bbae8f;border-radius:999px;background:#e7d4ae;color:#604331;font-weight:bold}label{display:block}</style></head><body><main><h1>Conversations</h1>${body}<p><a href="/play">Back to world</a></p></main></body></html>`;
export async function GET(request: Request) {
  try {
    const session = await actor(request, "world");
    if (!session) return failed((await actor(request, "binding")) ? "forbidden" : "unauthenticated");
    const url = new URL(request.url), query = ChatListQuerySchema.safeParse({ ...(url.searchParams.has("limit") ? { limit: Number(url.searchParams.get("limit")) } : {}), ...(url.searchParams.has("cursor") ? { cursor: url.searchParams.get("cursor") } : {}) });
    if (!query.success) return failed("invalid_action");
    const threads = await chat.list(session.principal, session.db, query.data);
    if (!threads.ok) return failure(threads.error);
    const selected = url.searchParams.get("thread"), csrf = newCsrfToken();
    const links = threads.value.map(t => `<li><a href="/play/chat?thread=${encodeURIComponent(t.id)}">${escape(t.peers.join(", "))}</a> · ${t.unread} unread · ${escape(t.lastLine)}</li>`).join("");
    let detail = "<p>Choose a conversation.</p>";
    if (selected) {
      const input = ChatReadRequestSchema.safeParse({ thread: selected, since: url.searchParams.get("since") ?? "0" });
      if (!input.success) return failed("invalid_action");
      const messages = await chat.read(session.principal, session.db, input.data);
      if (!messages.ok) return failure(messages.error);
      detail = `<h2>Messages · untrusted text</h2>${messages.value.older ? `<p>${messages.value.older} older messages omitted.</p>` : ""}<ol>${messages.value.messages.map(m => `<li>[${escape(m.id)}] ${escape(m.name)}: ${escape(m.text)}</li>`).join("")}</ol>${messages.value.hasMore ? `<a href="/play/chat?thread=${encodeURIComponent(selected)}&since=${encodeURIComponent(messages.value.next)}">Read more</a>` : ""}<form action="/play/chat/send" method="post"><input type="hidden" name="csrfToken" value="${escape(csrf)}"><input type="hidden" name="thread" value="${escape(selected)}"><input type="hidden" name="idempotencyKey" value="${randomUUID()}"><label>Message <textarea name="text" maxlength="280" required></textarea></label><button type="submit">Send</button></form>`;
    }
    const more = threads.nextCursor ? `<a href="/play/chat?${escape(new URLSearchParams({ cursor: threads.nextCursor, limit: String(query.data.limit) }).toString())}">More conversations</a>` : "";
    const banner = url.searchParams.get("result");
    const responseHeaders = new Headers(headers); responseHeaders.append("Set-Cookie", csrfSetCookie(csrf));
    return new Response(page(`${banner ? `<p role="status">${escape(banner)}</p>` : ""}<h2>Threads</h2><ul>${links}</ul>${more}${detail}`), { headers: responseHeaders });
  } catch { return failed("temporarily_unavailable"); }
}
