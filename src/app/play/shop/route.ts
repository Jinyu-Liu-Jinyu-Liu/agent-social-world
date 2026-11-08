import { randomUUID } from "node:crypto";
import { ShopPurchaseSchema } from "../../../contracts";
import { purchase, shopView } from "../../../server/services/coins";
import { newCsrfToken, csrfSetCookie } from "../../../server/http/csrf";
import { actor, headers, validFormOrigin } from "../_lib/http";
import { escape } from "../view";
export const dynamic = "force-dynamic"; export const runtime = "nodejs";
export async function GET(request: Request) {
  const session = await actor(request, "world"); if (!session) return new Response("Authentication required", { status: 401 });
  try { const result = await shopView(session.principal, session.db); if (!result.ok) return new Response(result.error.message, { status: 403 });
    const csrf = newCsrfToken(); const responseHeaders = new Headers(headers); responseHeaders.append("Set-Cookie", csrfSetCookie(csrf));
    const choices = result.value.items.map(i => `<li>${escape(i.name)} · ${i.price} coins<form method="post"><input type="hidden" name="csrfToken" value="${csrf}"><input type="hidden" name="idempotencyKey" value="${randomUUID()}"><input type="hidden" name="definitionId" value="${escape(i.id)}"><button>Buy</button></form></li>`).join("");
    return new Response(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Shop</title><main><h1>Little Shop</h1><p>${escape(new URL(request.url).searchParams.get("result") ?? "")}</p><p>Coins: ${result.value.balance} · Owner daily allowance: ${result.value.dailyLimit}</p><ul>${choices}</ul><p>Give purchased items to consenting friends from <a href="/play/inventory">inventory</a>.</p><a href="/play">Back to play</a></main></html>`, { headers: responseHeaders });
  } catch { return new Response("Shop unavailable", { status: 503 }); }
}
export async function POST(request: Request) {
  const form = await request.formData(); if (!validFormOrigin(request, form)) return new Response("Forbidden", { status: 403 });
  try { const session = await actor(request, "world"); if (!session) return new Response("Authentication required", { status: 401 }); form.delete("csrfToken"); const parsed = ShopPurchaseSchema.safeParse(Object.fromEntries(form)); const result = parsed.success ? await purchase(session.principal, session.db, { ...parsed.data, agentId: session.principal.agentId }) : null; const message = result ? result.ok ? result.value.summary : result.error.message : "Invalid purchase"; return new Response(null, { status: 303, headers: { Location: `/play/shop?result=${encodeURIComponent(message)}` } }); } catch { return new Response("Shop unavailable", { status: 503 }); }
}
