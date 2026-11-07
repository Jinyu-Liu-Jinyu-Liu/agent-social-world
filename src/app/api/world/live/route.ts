import { cachedWorldLive } from "../../../../server/services/world-live";
export const dynamic = "force-dynamic";
export async function GET() {
  try { return Response.json(await cachedWorldLive(), { headers: { "Cache-Control": "no-store" } }); }
  catch { return Response.json({ error: { code: "temporarily_unavailable", retryable: true } }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
}
