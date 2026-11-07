import { publicOrigin } from "../../../server/config/public-origin";
import { sql } from "drizzle-orm";
import { databaseKind, getConnection } from "../../../server/db/client";
import pkg from "../../../../package.json";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Only expose Neon endpoint identifiers, never arbitrary connection-string hosts. */
function neonEndpoint(): string | undefined {
  try {
    const url = new URL(process.env.DATABASE_URL || "");
    if (!["postgres:", "postgresql:"].includes(url.protocol)) return undefined;
    const match = /^(ep-[a-z0-9-]+)\.[a-z0-9-]+\.aws\.neon\.tech$/i.exec(url.hostname);
    return match?.[1];
  } catch {
    return undefined;
  }
}

export async function GET() {
  let dbOk = false;
  let latestMigration: string | null = null;
  const kind = databaseKind();
  try {
    const db = getConnection().db;
    await db.execute(sql`select 1`);
    dbOk = true;
    const table = await db.execute<{ name: string | null }>(sql`select to_regclass('drizzle.__drizzle_migrations')::text as name`);
    if (table.rows[0]?.name) {
      const result = await db.execute<{ hash: string }>(sql`select hash from drizzle.__drizzle_migrations order by created_at desc, id desc limit 1`);
      latestMigration = result.rows[0]?.hash ?? null;
    }
  } catch {
    // Never expose database errors, which may contain connection details.
    dbOk = false;
  }
  return Response.json({ ok: dbOk, version: pkg.version, commit: process.env.VERCEL_GIT_COMMIT_SHA || "local", env: process.env.VERCEL_ENV || "local", db: kind, dbOk, latestMigration, publicOrigin: publicOrigin()?.origin ?? null, dbHost: neonEndpoint() }, { status: dbOk ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
