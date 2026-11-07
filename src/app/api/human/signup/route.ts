import { authHandler } from "../../../../server/http/human-auth";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) { return authHandler(request, "signup"); }
