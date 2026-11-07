import { ownerAction } from "../../../../../../server/http/human-routes";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) { return ownerAction(request, (await context.params).id, "approve"); }
