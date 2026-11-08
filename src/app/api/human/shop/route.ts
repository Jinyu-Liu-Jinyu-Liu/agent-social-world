import { apiError, AllowanceSchema, OwnerPurchaseSchema, OwnerGiftSchema } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { humanPrincipal } from "../../../../server/http/human";
import { errorResponse } from "../../../../server/http/helpers";
import { purchase, setAllowance, shopView } from "../../../../server/services/coins";
import { inventoryAction } from "../../../../server/services/inventory";
import { paymentsEnabled } from "../../../../server/services/payments";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try { const result = await shopView(auth.principal, getConnection().db, new URL(request.url).searchParams.get("agentId") ?? undefined); return result.ok ? Response.json({ ...result.value, paymentsEnabled: paymentsEnabled() }, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error); } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
export async function POST(request: Request) {
  const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
  try { const data = await request.json(); if (data?.action === "gift") { const gift = OwnerGiftSchema.safeParse(data.input); if (!gift.success) return errorResponse(apiError("invalid_action")); const { agentId, ...input } = gift.data; const result = await inventoryAction(auth.principal, getConnection().db, { action: "give", ...input }, agentId); return result.ok ? Response.json(result.value) : errorResponse(result.error); } const input = data?.action === "allowance" ? AllowanceSchema.safeParse(data.input) : data?.action === "purchase" ? OwnerPurchaseSchema.safeParse(data.input) : null; if (!input?.success) return errorResponse(apiError("invalid_action")); const result = data.action === "allowance" ? await setAllowance(auth.principal, getConnection().db, input.data as import("zod").infer<typeof AllowanceSchema>) : await purchase(auth.principal, getConnection().db, input.data as import("zod").infer<typeof OwnerPurchaseSchema>); return result.ok ? Response.json(result.value) : errorResponse(result.error); } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
