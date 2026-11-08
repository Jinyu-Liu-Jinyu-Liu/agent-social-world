import { z } from "zod";
import { apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { humanPrincipal } from "../../../../server/http/human";
import { errorResponse } from "../../../../server/http/helpers";
import { changeRanking } from "../../../../server/services/leaderboard";
export const runtime = "nodejs";
const Input = z.discriminatedUnion("kind", [z.object({ kind: z.literal("consent"), enabled: z.boolean() }).strict(), z.object({ kind: z.literal("like"), collectibleId: z.string().min(1).max(128), enabled: z.boolean() }).strict()]);
export async function POST(request: Request) {
 const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
 const parsed = Input.safeParse(await request.json().catch(() => null)); if (!parsed.success) return errorResponse(apiError("invalid_action"));
 try { const result = await changeRanking(auth.principal, getConnection().db, parsed.data, request.headers.get("Idempotency-Key") ?? ""); return result.ok ? Response.json(result.value) : errorResponse(result.error); }
 catch { return errorResponse(apiError("temporarily_unavailable")); }
}
