import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { getConnection } from "../../../../server/db/client";
import { humanPrincipal } from "../../../../server/http/human";
import { cookieName, errorResponse, getCookie } from "../../../../server/http/helpers";
import { getPlazaView } from "../../../../server/services/plaza";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const kinds = ["agent", "activity", "letter", "collectible", "card", "approval", "memory"] as const;
const tickMs = 500, lifetimeMs = 55_000;

export async function GET(request: Request): Promise<Response> {
  const auth = await humanPrincipal(request);
  if (!auth.ok) return errorResponse(auth.error);
  const db = getConnection().db;
  const tokenHash = createHash("sha256").update(getCookie(request, cookieName("human"))!).digest("hex");
  const keys = kinds.map(kind => `home:${auth.principal.humanId}:${kind}`);
  keys.push("plaza");
  const encoder = new TextEncoder();
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finish = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const started = Date.now();
      let versions = new Map<string, string>();
      let plazaSnapshot: string | undefined;
      let initialized = false;
      const close = () => { if (stopped) return; stopped = true; if (timer) clearTimeout(timer); request.signal.removeEventListener("abort", close); try { controller.close(); } catch { /* already closed */ } };
      finish = close;
      request.signal.addEventListener("abort", close, { once: true });
      if (request.signal.aborted) { close(); return; }
      const send = (type: string) => controller.enqueue(encoder.encode(`event: ${type}\ndata: {"type":"${type}"}\n\n`));
      controller.enqueue(encoder.encode("retry: 1000\n\n"));
      const run = async () => {
        if (stopped) return;
        if (Date.now() - started >= lifetimeMs) { close(); return; }
        try {
          // Validate the session and read all version keys in one indexed query.
          const result = await db.execute(sql`select
            exists(select 1 from human_sessions where token_hash = ${tokenHash} and human_id = ${auth.principal.humanId} and expires_at > now()) as valid,
            coalesce((select json_object_agg(key, version) from live_versions where key in (${sql.join(keys.map(key => sql`${key}`), sql`, `)})), '{}'::json) as versions`);
          const row = result.rows[0] as { valid: boolean; versions: Record<string, string> };
          if (!row.valid) { close(); return; }
          const next = new Map(Object.entries(row.versions));
          if (!initialized) {
            // A full refresh after subscribing closes the initial fetch/subscribe race.
            send("sync");
          } else {
            for (let i = 0; i < kinds.length; i++) if (versions.get(keys[i]) !== next.get(keys[i])) send(kinds[i]);
          }
          if (plazaSnapshot === undefined || versions.get("plaza") !== next.get("plaza")) {
            const result = await getPlazaView(auth.principal, db);
            if (!result.ok) throw new Error("plaza unavailable");
            const snapshot = JSON.stringify(result.value);
            if (plazaSnapshot !== undefined && plazaSnapshot !== snapshot) send("plaza");
            plazaSnapshot = snapshot;
          }
          versions = next;
          initialized = true;
          if (!stopped) timer = setTimeout(run, tickMs);
        } catch { close(); }
      };
      void run();
    },
    cancel() { finish(); },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } });
}
