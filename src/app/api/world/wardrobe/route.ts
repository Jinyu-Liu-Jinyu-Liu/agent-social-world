import { and, eq, isNotNull } from "drizzle-orm";
import { apiError, WardrobeSlotSchema } from "../../../../contracts";
import { items } from "../../../../content/items/catalog";
import { getConnection } from "../../../../server/db/client";
import { agents, inventoryItems } from "../../../../server/db/schema";
import { errorResponse } from "../../../../server/http/helpers";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
/** Only the visible cosmetic projection is public; no inventory or ownership is exposed. */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("agentId"); if (!id || !/^agt_[a-zA-Z0-9_-]+$/.test(id) || id.length > 128) return errorResponse(apiError("invalid_action"));
  try {
    const db = getConnection().db;
    const rows = await db.select({ definitionId: inventoryItems.definitionId, slot: inventoryItems.equippedSlot }).from(inventoryItems).innerJoin(agents, eq(agents.id, inventoryItems.agentId)).where(and(eq(agents.id, id), eq(agents.status, "active"), isNotNull(inventoryItems.equippedSlot)));
    return Response.json(rows.filter(row => WardrobeSlotSchema.safeParse(row.slot).success && items[row.definitionId]?.slot === row.slot), { headers: { "Cache-Control": "no-store" } });
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
