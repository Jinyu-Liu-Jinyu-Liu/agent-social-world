import { cachedWorldLive } from "../../../../../server/services/world-live";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const tickMs = 1000, lifetimeMs = 55_000;
export function GET(request: Request) {
  const encoder = new TextEncoder();
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finish = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const started = Date.now();
      const close = () => { if (stopped) return; stopped = true; if (timer) clearTimeout(timer); request.signal.removeEventListener("abort", close); try { controller.close(); } catch { /* already closed */ } };
      finish = close;
      request.signal.addEventListener("abort", close, { once: true });
      if (request.signal.aborted) { close(); return; }
      controller.enqueue(encoder.encode("retry: 1000\n\n"));
      const run = async () => {
        if (stopped) return;
        if (Date.now() - started >= lifetimeMs) { close(); return; }
        try {
          const value = await cachedWorldLive();
          if (!stopped) { controller.enqueue(encoder.encode(`event: snapshot\ndata: ${JSON.stringify(value)}\n\n`)); timer = setTimeout(run, tickMs); }
        } catch { close(); }
      };
      void run();
    },
    cancel() { finish(); },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } });
}
