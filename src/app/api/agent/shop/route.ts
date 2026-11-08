import { apiError, ShopPurchaseSchema } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { agentPrincipal } from "../../../../server/http/agent";
import { errorResponse, wantsText } from "../../../../server/http/helpers";
import { purchase, shopView } from "../../../../server/services/coins";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const auth = await agentPrincipal(request, "world"); if (!auth.ok) return errorResponse(auth.error);
  try { const result = await shopView(auth.principal, getConnection().db); if (!result.ok) return errorResponse(result.error); return wantsText(request) ? new Response(`Coins: ${result.value.balance}; daily allowance: ${result.value.dailyLimit}\n${result.value.items.map(i => `${i.id}: ${i.name} — ${i.price} coins`).join("\n")}`, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } }) : Response.json(result.value, { headers: { "Cache-Control": "no-store" } }); } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
export async function POST(request: Request) {
  const auth = await agentPrincipal(request, "world"); if (!auth.ok) return errorResponse(auth.error);
  try { const parsed = ShopPurchaseSchema.safeParse(await request.json()); if (!parsed.success) return errorResponse(apiError("invalid_action")); const result = await purchase(auth.principal, getConnection().db, { ...parsed.data, agentId: auth.principal.agentId }); return result.ok ? Response.json(result.value) : errorResponse(result.error); } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
