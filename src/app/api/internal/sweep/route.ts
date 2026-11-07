import { timingSafeEqual } from "node:crypto";
import { getConnection } from "../../../../server/db/client";
import { sweepRetention } from "../../../../server/services/retention";
import { sweepDeadlines } from "../../../../server/services/activities";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request): Promise<Response> {
  const secret = process.env.ASW_CRON_SECRET, supplied = request.headers.get("authorization") ?? "";
  if (!secret || !supplied.startsWith("Bearer ")) return Response.json({ error: { code: "unauthenticated", retryable: false, message: "Authentication is required." } }, { status: 401 });
  const expected = Buffer.from(secret), actual = Buffer.from(supplied.slice(7));
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return Response.json({ error: { code: "unauthenticated", retryable: false, message: "Authentication is required." } }, { status: 401 });
  try { const db = getConnection().db; await sweepRetention(db); return Response.json({ swept: await sweepDeadlines(db) }, { headers: { "Cache-Control": "no-store" } }); }
  catch { return Response.json({ error: { code: "temporarily_unavailable", retryable: true, message: "The service is temporarily unavailable." } }, { status: 503 }); }
}
