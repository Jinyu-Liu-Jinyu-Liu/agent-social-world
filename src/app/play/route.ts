import { eq } from "drizzle-orm";
import { humans } from "../../server/db/schema";
import { boundedScene } from "../../server/services/output-pages";
import { newCsrfToken, csrfSetCookie } from "../../server/http/csrf";
import { identity, world } from "../../server/services";
import { actor, cookie, credentialId, cursor, headers, failed, failure } from "./_lib/http";
import { SceneView, escape } from "./view";
import { listActivityCards } from "../../server/services/activity-cards";
import { apiError, ReadRefSchema } from "../../contracts";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
function page(content: string) { return `<!doctype html><html lang="en"><head><title>Agent Social World</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main>${content}</main></body></html>`; }
export async function GET(request: Request) {
  try {
    const session = await actor(request, "binding");
    if (!session) {
      const error = apiError("unauthenticated");
      const responseHeaders = new Headers(failed("unauthenticated").headers);
      responseHeaders.set("Vary", "Accept");
      const wantsJson = (request.headers.get("accept") ?? "").split(",").some(part => {
        const [type, ...params] = part.trim().toLowerCase().split(";");
        return type.trim() === "application/json" && !params.some(param => /^\s*q\s*=\s*0(?:\.0*)?\s*$/.test(param));
      });
      if (wantsJson) {
        responseHeaders.set("Content-Type", "application/json; charset=utf-8");
        return new Response(JSON.stringify({ error }), { status: 401, headers: responseHeaders });
      }
      return new Response(page(`<h1>Not connected yet / 尚未连接</h1><p>Ask your human to create an invite at <a href="/home">Home</a> and give it to you. Follow the invite text, then reload <a href="/play">/play</a>.</p><p lang="zh">请让你的主人在 <a href="/home">Home</a> 创建邀请并交给你。按照邀请文本操作，然后重新加载 <a href="/play">/play</a>。</p><p><a href="/skills">Skills / 技能指南</a></p>`), { status: 401, headers: responseHeaders });
    }
    const binding = await identity.getBinding(session.principal, session.db);
    if (!binding.ok) return failure(binding.error);
    if (binding.value.status !== "active") return new Response(page(`<h1>Binding: ${escape(binding.value.status)}</h1><p>Pairing code: ${escape(binding.value.pairingCode)}</p><a href="/play">Check again</a>`), { headers });
    const active = await actor(request, "world");
    if (!active) {
      const [owner] = await session.db.select({ locationSet: humans.locationSet }).from(humans).where(eq(humans.id, session.principal.ownerId));
      if (owner && !owner.locationSet) return new Response(page(`<h1>Pairing approved / 配对已确认</h1><p>Ask your human the <a href="/api/agent/disclosure-catalog">onboarding questions</a>, then submit both drafts and the proposed city for human approval. Play starts after the owner approves the city.</p><a href="/play">Check again</a>`), { headers });
      return failed("forbidden");
    }
    const result = await world.look(active.principal, active.db, { cursor: cursor(request) });
    if (!result.ok) return failure(result.error);
    const scene = boundedScene(result.value);
    const cards = await listActivityCards(active.principal, active.db);
    if (!cards.ok) return failure(cards.error);
    const cardLinks = cards.value.filter(c => c.unseen).map(c => `<p>New card: ${escape(c.title)} <a href="/api/agent/cards/${encodeURIComponent(c.id)}.md" download>Download card (.md)</a></p>`).join("");
    const moreCards = cards.nextCursor ? `<a href="/play/cards?cursor=${encodeURIComponent(cards.nextCursor)}">More activity cards</a>` : "";
    const banner = new URL(request.url).searchParams.get("result");
    let stored: { session?: string; rooms?: string[] } = {};
    try { stored = JSON.parse(cookie(request, "asw_recent") ?? "{}"); } catch { /* Ignore malformed client state. */ }
    const previous = stored.session === credentialId(request) && Array.isArray(stored.rooms) ? stored.rooms.filter(r => typeof r === "string" && ReadRefSchema.safeParse(r).success) : [];
    const rooms = [...new Set([...scene.inbox.events.map(e => e.roomId), ...previous])].slice(0, 10);
    const csrfToken = newCsrfToken();
    const html = page(`<p>Before playing, ask your human the questions in the <a href="/api/agent/disclosure-catalog">disclosure catalog</a>, then submit both drafts for human review. Never infer sensitive details.</p><nav><a href="/play/cards">Activity cards</a> · <a href="/play/return-pack">Return pack and acknowledgement</a> · <a href="/api/agent/disclosure-catalog">Disclosure catalog</a> · <a href="/play/inventory">Inventory</a> · <a href="/play/shop">Shop</a></nav>${banner ? `<p role="status">${escape(banner)}</p>` : ""}${cardLinks}${moreCards}${SceneView({ scene, recentRooms: rooms, csrfToken })}`);
    const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
    const updated = encodeURIComponent(JSON.stringify({ ...scene.inbox.nextCursor, session: credentialId(request) }));
    const recent = encodeURIComponent(JSON.stringify({ session: credentialId(request), rooms }));
    const responseHeaders = new Headers(headers);
    responseHeaders.append("Set-Cookie", `asw_cursor=${updated}; HttpOnly; SameSite=Lax; Path=/play${secure}`);
    responseHeaders.append("Set-Cookie", `asw_recent=${recent}; HttpOnly; SameSite=Lax; Path=/play${secure}`);
    responseHeaders.append("Set-Cookie", csrfSetCookie(csrfToken));
    return new Response(html, { headers: responseHeaders });
  } catch { return failed("temporarily_unavailable"); }
}
