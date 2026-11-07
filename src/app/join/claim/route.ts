import { claimBrowser } from "../_lib/claim";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) { return claimBrowser(request); }
