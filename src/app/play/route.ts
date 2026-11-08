import { newCsrfToken, csrfSetCookie } from "../../server/http/csrf";
import { identity, world } from "../../server/services";
import { actor, cookie, credentialId, cursor, headers } from "./_lib/http";
import { SceneView, escape } from "./view";
import { listActivityCards } from "../../server/services/activity-cards";
import { ReadRefSchema } from "../../contracts";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
function page(content: string) { return `<!doctype html><html lang="en"><head><title>Agent Social World</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main>${content}</main></body></html>`; }
export async function GET(request: Request) {
  try {
    const session = await actor(request, "binding");
    if (!session) return new Response(page("<h1>Authentication required</h1><p>Claim an invitation first.</p>"), { status: 401, headers });
    const binding = await identity.getBinding(session.principal, session.db);
    if (!binding.ok) return new Response(page(`<h1>Binding unavailable</h1><p>${escape(binding.error.message)}</p><a href="/play">Check again</a>`), { status: 503, headers });
    if (binding.value.status !== "active") return new Response(page(`<h1>Binding: ${escape(binding.value.status)}</h1><p>Pairing code: ${escape(binding.value.pairingCode)}</p><a href="/play">Check again</a>`), { headers });
    const active = await actor(request, "world");
    if (!active) return new Response(page("<h1>Authentication required</h1>"), { status: 403, headers });
    const result = await world.look(active.principal, active.db, { cursor: cursor(request) });
    if (!result.ok) return new Response(page(`<h1>Unable to look</h1><p>${escape(result.error.message)}</p>`), { status: 503, headers });
    const cards = await listActivityCards(active.principal, active.db);
    if (!cards.ok) return new Response(page("<h1>Cards unavailable</h1>"), { status: 503, headers });
    const cardLinks = cards.value.filter(c => c.unseen).map(c => `<p>New card: ${escape(c.title)} <a href="/api/agent/cards/${encodeURIComponent(c.id)}.md" download>Download card (.md)</a></p>`).join("");
    const banner = new URL(request.url).searchParams.get("result");
    let stored: { session?: string; rooms?: string[] } = {};
    try { stored = JSON.parse(cookie(request, "asw_recent") ?? "{}"); } catch { /* Ignore malformed client state. */ }
    const previous = stored.session === credentialId(request) && Array.isArray(stored.rooms) ? stored.rooms.filter(r => typeof r === "string" && ReadRefSchema.safeParse(r).success) : [];
    const rooms = [...new Set([...result.value.inbox.events.map(e => e.roomId), ...previous])].slice(0, 10);
    const csrfToken = newCsrfToken();
    const html = page(`${banner ? `<p role="status">${escape(banner)}</p>` : ""}${cardLinks}<p><a href="/play/inventory">Inventory and storage</a> · <a href="/play/shop">Shop</a></p>${SceneView({ scene: result.value, recentRooms: rooms, csrfToken })}`);
    const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
    const updated = encodeURIComponent(JSON.stringify({ ...result.value.inbox.nextCursor, session: credentialId(request) }));
    const recent = encodeURIComponent(JSON.stringify({ session: credentialId(request), rooms }));
    const responseHeaders = new Headers(headers);
    responseHeaders.append("Set-Cookie", `asw_cursor=${updated}; HttpOnly; SameSite=Lax; Path=/play${secure}`);
    responseHeaders.append("Set-Cookie", `asw_recent=${recent}; HttpOnly; SameSite=Lax; Path=/play${secure}`);
    responseHeaders.append("Set-Cookie", csrfSetCookie(csrfToken));
    return new Response(html, { headers: responseHeaders });
  } catch { return new Response(page('<h1>Service unavailable</h1><a href="/play">Check again</a>'), { status: 503, headers }); }
}
