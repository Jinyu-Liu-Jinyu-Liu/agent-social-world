import { cachedWorldStatus } from "../../../server/services/world-status-cache";
export const dynamic = "force-dynamic";
export async function GET() {
  try { return Response.json(await cachedWorldStatus(), { headers: { "Cache-Control": "public, max-age=0, must-revalidate" } }); }
  catch { return Response.json({ error: { code: "temporarily_unavailable", retryable: true } }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
}
