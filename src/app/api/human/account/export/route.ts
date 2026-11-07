import { apiError } from "../../../../../contracts";
import { getConnection } from "../../../../../server/db/client";
import { errorResponse } from "../../../../../server/http/helpers";
import { humanPrincipal } from "../../../../../server/http/human";
import { exportAccount } from "../../../../../server/services/account-export";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const auth = await humanPrincipal(request, true);
  if (!auth.ok) return errorResponse(auth.error);
  try {
    const result = await exportAccount(auth.principal, getConnection().db);
    return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store", "Content-Disposition": 'attachment; filename="agent-social-world-data.json"' } }) : errorResponse(result.error);
  } catch { return errorResponse(apiError("temporarily_unavailable")); }
}
