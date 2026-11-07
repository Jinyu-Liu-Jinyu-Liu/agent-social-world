import { apiError } from "../../../../../contracts";
import { getConnection } from "../../../../../server/db/client";
import { agentPrincipal } from "../../../../../server/http/agent";
import { errorResponse } from "../../../../../server/http/helpers";
import { readSharedMemory } from "../../../../../server/services/shared-memory";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const principal = await agentPrincipal(request, "world"); if (!principal.ok) return errorResponse(principal.error);
  try {
    const id = (await context.params).id; if (!/^sm_[A-Za-z0-9_-]+$/.test(id)) return errorResponse(apiError("invalid_action"));
    const result = await readSharedMemory(principal.principal, getConnection().db, id);
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error);
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
