import { apiError, InventoryActionSchema } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { agentPrincipal } from "../../../../server/http/agent";
import { errorResponse, wantsText } from "../../../../server/http/helpers";
import { inventoryAction, listInventory } from "../../../../server/services/inventory";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const auth = await agentPrincipal(request, "world"); if (!auth.ok) return errorResponse(auth.error);
  try {
    const result = await listInventory(auth.principal, getConnection().db); if (!result.ok) return errorResponse(result.error);
    if (wantsText(request)) return new Response(result.value.items.map(item => `${item.id} ${item.definition?.name ?? "Unknown"} x${item.quantity} [${item.location}${item.equippedSlot ? `, equipped ${item.equippedSlot}` : ""}] · ${item.definition?.rarity ?? "unknown"} · from ${item.sourceActivity ?? item.source}`).join("\n") || "Inventory empty.", { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    return Response.json(result.value, { headers: { "Cache-Control": "no-store" } });
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
export async function POST(request: Request) {
  const auth = await agentPrincipal(request, "world"); if (!auth.ok) return errorResponse(auth.error);
  try {
    const body = InventoryActionSchema.safeParse(await request.json()); if (!body.success) return errorResponse(apiError("invalid_action"));
    const result = await inventoryAction(auth.principal, getConnection().db, body.data); return result.ok ? Response.json(result.value) : errorResponse(result.error);
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
