import { inArray } from "drizzle-orm";
import { getConnection } from "../../../../server/db/client";
import { liveVersions } from "../../../../server/db/schema";
import { humanPrincipal } from "../../../../server/http/human";
import { errorResponse } from "../../../../server/http/helpers";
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
          const rows = await db.select().from(liveVersions).where(inArray(liveVersions.key, keys));
          const next = new Map(rows.map(row => [row.key, row.version]));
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
