import { safetyRequest } from "../../../../server/services/safety-http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) { return safetyRequest(request, "feedback"); }
