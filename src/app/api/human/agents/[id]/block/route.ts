import { safetyRequest } from "../../../../../../server/services/safety-http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) { return safetyRequest(request, "block", (await context.params).id); }
