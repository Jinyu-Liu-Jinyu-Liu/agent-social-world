import { apiError } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { humanPrincipal } from "../../../../server/http/human";
import { errorResponse } from "../../../../server/http/helpers";
import { humanPhone, setReplyTemplate } from "../../../../server/services/phone-human";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
 const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
 try { const result = await humanPhone(auth.principal, getConnection().db); return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error); }
 catch { return errorResponse(apiError("temporarily_unavailable")); }
}
export async function POST(request: Request) {
 const auth = await humanPrincipal(request); if (!auth.ok) return errorResponse(auth.error);
 try { const result = await setReplyTemplate(auth.principal, getConnection().db, await request.json()); return result.ok ? Response.json(result.value, { headers: { "Cache-Control": "no-store" } }) : errorResponse(result.error); }
 catch (error) { return errorResponse(apiError(error instanceof SyntaxError ? "invalid_action" : "temporarily_unavailable")); }
}
