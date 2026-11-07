import { sql } from "drizzle-orm";
import { getConnection } from "@/server/db/client";
import pkg from "../../../../package.json";
export const dynamic = "force-dynamic";
export async function GET() {
  let dbOk = false;
  const kind = process.env.DATABASE_URL ? "postgres" : "pglite";
  try { await getConnection().db.execute(sql`select 1`); dbOk = true; } catch { /* Report the failure without exposing connection details. */ }
  return Response.json({ ok: dbOk, version: pkg.version, commit: process.env.VERCEL_GIT_COMMIT_SHA || "local", db: kind, dbOk }, { status: dbOk ? 200 : 503 });
}
