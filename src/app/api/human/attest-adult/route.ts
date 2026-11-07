import { and, eq, isNull } from "drizzle-orm";
import { IdempotencyKeySchema, apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { humans } from "../../../../server/db/schema";
import { errorResponse, safeNext } from "../../../../server/http/helpers";
import { humanPrincipal } from "../../../../server/http/human";

export async function POST(request: Request) {
  const auth = await humanPrincipal(request, true);
  if (!auth.ok) return errorResponse(auth.error);
  try {
    const form = await request.formData();
    if (form.get("adultAttested") !== "on" || !IdempotencyKeySchema.safeParse(form.get("idempotencyKey")).success) return errorResponse({ ...apiError("invalid_action"), message: "You must confirm that you are 18 or older." });
    await getConnection().db.update(humans).set({ adultAttestedAt: new Date() }).where(and(eq(humans.id, auth.principal.humanId), isNull(humans.adultAttestedAt)));
    return new Response(null, { status: 303, headers: { Location: new URL(safeNext(String(form.get("next") ?? "")), request.url).toString(), "Cache-Control": "no-store" } });
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
