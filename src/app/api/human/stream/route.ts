import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { ActivityIdSchema, InboxSeqSchema, apiError, type PlazaView } from "../../../../contracts";
import { getConnection } from "../../../../server/db/client";
import { humanPrincipal } from "../../../../server/http/human";
import { cookieName, errorResponse, getCookie } from "../../../../server/http/helpers";
import { choreographyAfter, choreographyHead } from "../../../../server/services/choreography";
import { getPlazaView } from "../../../../server/services/plaza";
import { getActivityRoomView } from "../../../../server/services/activity-room";
import { plazaDelta } from "../../../../lib/realtime/plaza-delta";
import { settleDueMovements } from "../../../../server/services/movement";
import { subscribeLive } from "../../../../server/services/live-notify";
import { renewSpectating, startSpectating, stopSpectating } from "../../../../server/services/spectators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const kinds = ["agent", "activity", "letter", "collectible", "card", "approval", "memory"] as const;
const fallbackMs = 500, reconcileMs = 1000, lifetimeMs = 55_000;
// Match the Plaza client's former four-second polling cadence for time-based expiry.
const plazaReconcileMs = 4_000;

export async function GET(request: Request): Promise<Response> {
  const auth = await humanPrincipal(request);
  if (!auth.ok) return errorResponse(auth.error);
  const connection = getConnection();
  const db = connection.db;
  const tokenHash = createHash("sha256").update(getCookie(request, cookieName("human"))!).digest("hex");
  const params = new URL(request.url).searchParams;
  const visualSlots = params.get("visual_slots") === "1";
  const watch = params.get("watch");
  const watchId = watch === null ? undefined : ActivityIdSchema.safeParse(watch);
  if (watchId && !watchId.success) return errorResponse(apiError("not_found"));
  let leaseId: string | undefined;
  if (watchId?.success) {
    try {
      const visible = await getActivityRoomView(auth.principal, db);
      if (!visible.ok) return errorResponse(visible.error);
      if (!visible.value.sessions.some(session => session.id === watchId.data)) return errorResponse(apiError("not_found"));
      leaseId = randomUUID();
      await startSpectating(db, leaseId, watchId.data, auth.principal.humanId, tokenHash);
    } catch { return errorResponse(apiError("temporarily_unavailable")); }
  }
  const resume = request.headers.get("last-event-id") ?? new URL(request.url).searchParams.get("after");
  const cursor = resume === null ? undefined : InboxSeqSchema.safeParse(resume);
  if (cursor && !cursor.success) return errorResponse(apiError("invalid_action"));
  const keys = kinds.map(kind => `home:${auth.principal.humanId}:${kind}`);
  keys.push("plaza", `choreography:${auth.principal.humanId}`);
  const encoder = new TextEncoder();
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finish = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const started = Date.now();
      let versions = new Map<string, string>();
      let plazaSnapshot: PlazaView | undefined;
      let nextPlazaReconcile = 0;
      let sequence = 0;
      let choreographyCursor: bigint | undefined = cursor?.success ? BigInt(cursor.data) : undefined;
      let nextArrival = Infinity;
      let initialized = false;
      let lastLeaseRenewal = Date.now();
      let unsubscribe: (() => Promise<void>) | undefined;
      let connected = false, running = false, pending = false;
      const close = () => { if (stopped) return; stopped = true; if (timer) clearTimeout(timer); if (unsubscribe) void unsubscribe().catch(() => {}); request.signal.removeEventListener("abort", close); if (leaseId) void stopSpectating(db, leaseId).catch(() => {}); try { controller.close(); } catch { /* already closed */ } };
      finish = close;
      request.signal.addEventListener("abort", close, { once: true });
      if (request.signal.aborted) { close(); return; }
      const send = (type: string) => controller.enqueue(encoder.encode(`event: ${type}\ndata: {"type":"${type}"}\n\n`));
      controller.enqueue(encoder.encode("retry: 1000\n\n"));
      const run = async () => {
        if (stopped) return;
        if (running) { pending = true; return; }
        running = true;
        if (timer) clearTimeout(timer);
        if (Date.now() - started >= lifetimeMs) { close(); running = false; return; }
        try {
          if (Date.now() >= nextArrival) { nextArrival = Infinity; await settleDueMovements(db); }
          // Validate the session and read all version keys in one indexed query.
          const result = await db.execute(sql`select
            exists(select 1 from human_sessions where token_hash = ${tokenHash} and human_id = ${auth.principal.humanId} and expires_at > now()) as valid,
            coalesce((select json_object_agg(key, version) from live_versions where key in (${sql.join(keys.map(key => sql`${key}`), sql`, `)})), '{}'::json) as versions`);
          const row = result.rows[0] as { valid: boolean; versions: Record<string, string> };
          if (!row.valid) { close(); return; }
          if (leaseId && watchId?.success && Date.now() - lastLeaseRenewal >= 5_000) {
            const visible = await getActivityRoomView(auth.principal, db);
            if (!visible.ok || !visible.value.sessions.some(session => session.id === watchId.data)) { close(); return; }
            if (stopped) return;
            await renewSpectating(db, leaseId);
            lastLeaseRenewal = Date.now();
          }
          if (choreographyCursor === undefined) choreographyCursor = await choreographyHead(db, auth.principal.humanId);
          if (!initialized) {
            // Establish a cursor even before the first action and provide the server clock.
            controller.enqueue(encoder.encode(`id: ${choreographyCursor}\nevent: sync\ndata: ${JSON.stringify({ type: "sync", at: new Date().toISOString() })}\n\n`));
          }
          const changes = await choreographyAfter(db, auth.principal, choreographyCursor);
          choreographyCursor = changes.last;
          for (const cue of changes.events) controller.enqueue(encoder.encode(`id: ${cue.cursor}\nevent: choreography\ndata: ${JSON.stringify(cue)}\n\n`));
          if (changes.events.length === 100) pending = true;
          const next = new Map(Object.entries(row.versions));
          if (initialized) {
            for (let i = 0; i < kinds.length; i++) if (versions.get(keys[i]) !== next.get(keys[i])) send(kinds[i]);
          }
          if (plazaSnapshot === undefined || versions.get("plaza") !== next.get("plaza") || (visualSlots && Date.now() >= nextPlazaReconcile)) {
            const result = await getPlazaView(auth.principal, db, { visualSlots });
            if (!result.ok) throw new Error("plaza unavailable");
            const snapshot = result.value;
            nextPlazaReconcile = Date.now() + plazaReconcileMs;
            nextArrival = Math.min(Infinity, ...snapshot.agents.flatMap(agent => agent.movement ? [Date.parse(agent.movement.endsAt)] : []));
            if (plazaSnapshot === undefined) {
              controller.enqueue(encoder.encode(`event: world_snapshot\ndata: ${JSON.stringify({ seq: sequence, view: snapshot })}\n\n`));
            } else {
              const delta = plazaDelta(plazaSnapshot, snapshot, sequence);
              if (delta) {
                sequence = delta.seq;
                controller.enqueue(encoder.encode(`event: world_delta\ndata: ${JSON.stringify(delta)}\n\n`));
                send("plaza");
              }
            }
            plazaSnapshot = snapshot;
          }
          versions = next;
          initialized = true;
        } catch { close(); }
        finally {
          running = false;
          if (!stopped) {
            if (pending) { pending = false; void run(); }
            else timer = setTimeout(run, Math.min(connected ? reconcileMs : fallbackMs, Math.max(0, nextArrival - Date.now())));
          }
        }
      };
      void subscribeLive(connection, key => { if (keys.includes(key)) void run(); }, () => { connected = false; void run(); }).then(stop => {
        if (stopped) { void stop(); return; }
        unsubscribe = stop; connected = true;
        // LISTEN commits before reading versions, closing the subscription race.
        void run();
      }).catch(() => { connected = false; void run(); });
    },
    cancel() { finish(); },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } });
}
