"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChoreographyEventSchema, InboxSeqSchema, PlazaViewSchema, type PlazaView } from "../../contracts";
import { PlazaDeltaSchema, applyPlazaDelta } from "../realtime/plaza-delta";
import { attachChoreography, publishChoreography, synchronizeChoreographyClock } from "../realtime/choreography-bus";

/** SSE invalidations with polling fallback; explicit refresh can reconcile a live snapshot. */
export function useLive<T>(fn: () => Promise<T>, section: "home" | "plaza" | "activity-room", ms = 4000, watching?: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const running = useRef(false);
  const pending = useRef(false);
  const generation = useRef(0);
  const snapshotActive = useRef(false);
  const animationCursor = useRef<string | undefined>(undefined);
  const plazaSnapshot = useRef<PlazaView | undefined>(undefined);
  const resync = useRef<(() => void) | undefined>(undefined);
  const refresh = useCallback(async () => {
    if (running.current) { pending.current = true; return; }
    running.current = true;
    do {
      pending.current = false;
      const atStart = generation.current;
      try {
        const value = await fn();
        if (atStart === generation.current) {
          if (snapshotActive.current) {
            // The stream delta is relative to its own snapshot. Reconnect instead of
            // mixing a newer polling result with that older delta base.
            if (JSON.stringify(value) !== JSON.stringify(plazaSnapshot.current)) resync.current?.();
          } else setData(value);
          setError(undefined);
        }
      } catch (e) { if (atStart === generation.current) setError(e instanceof Error ? e.message : "Something went wrong."); }
      finally { setLoading(false); }
    } while (pending.current);
    running.current = false;
  }, [fn]);
  useEffect(() => {
    let source: EventSource | undefined;
    const detachChoreography = attachChoreography();
    const run = () => { if (!document.hidden) void refresh(); };
    run();
    if (typeof EventSource !== "undefined") {
      const connect = () => {
        let view: PlazaView | undefined, sequence = 0;
        const params = new URLSearchParams();
        if (watching) params.set("watch", watching);
        if (section === "plaza") params.set("visual_slots", "1");
        if (animationCursor.current) params.set("after", animationCursor.current);
        const stream = new EventSource(`/api/human/stream${params.size ? `?${params}` : ""}`);
        source = stream;
        resync.current = () => { if (source !== stream) return; stream.close(); snapshotActive.current = false; plazaSnapshot.current = undefined; connect(); };
        stream.onopen = () => { if (source === stream) run(); };
        stream.onerror = () => { if (source !== stream) return; view = undefined; snapshotActive.current = false; run(); };
        stream.addEventListener("sync", event => {
          try { const data: unknown = JSON.parse((event as MessageEvent).data); if (data && typeof data === "object" && "at" in data && typeof data.at === "string") synchronizeChoreographyClock(data.at); } catch { /* Older servers may omit the clock. */ }
          const initial = InboxSeqSchema.safeParse((event as MessageEvent).lastEventId);
          if (initial.success && (!animationCursor.current || BigInt(initial.data) > BigInt(animationCursor.current))) animationCursor.current = initial.data;
          run();
        });
        stream.addEventListener("choreography", event => {
          if (source !== stream) return;
          try {
            const cue = ChoreographyEventSchema.parse(JSON.parse((event as MessageEvent).data));
            if (animationCursor.current && BigInt(cue.cursor) <= BigInt(animationCursor.current)) return;
            animationCursor.current = cue.cursor;
            publishChoreography(cue);
          } catch { /* Ignore invalid data; state snapshots remain authoritative. */ }
        });
        for (const type of ["sync", "agent", "plaza"]) stream.addEventListener(type, () => window.dispatchEvent(new Event("asw-appearance-update")));
        if (section === "plaza") {
          stream.addEventListener("world_snapshot", event => {
            if (source !== stream) return;
            try {
              const raw: unknown = JSON.parse((event as MessageEvent).data);
              if (!raw || typeof raw !== "object" || !("view" in raw) || !("seq" in raw) || raw.seq !== 0) throw Error("Invalid snapshot");
              const parsed = PlazaViewSchema.parse(raw.view);
              view = parsed; plazaSnapshot.current = parsed; sequence = 0; snapshotActive.current = true; generation.current++; setData(parsed as T); setError(undefined); setLoading(false);
            } catch { view = undefined; snapshotActive.current = false; run(); }
          });
          stream.addEventListener("world_delta", event => {
            if (source !== stream) return;
            try {
              const delta = PlazaDeltaSchema.parse(JSON.parse((event as MessageEvent).data));
              const next = view && applyPlazaDelta(view, sequence, delta);
              if (!next) { stream.close(); snapshotActive.current = false; connect(); return; }
              view = next.view; plazaSnapshot.current = next.view; sequence = next.sequence; generation.current++; setData(view as T); setError(undefined);
            } catch { stream.close(); snapshotActive.current = false; connect(); }
          });
        }
        for (const type of section === "home" ? ["agent", "activity", "letter", "collectible", "card", "approval", "memory"] : section === "activity-room" ? ["plaza", "activity", "agent", "collectible"] : ["plaza"]) stream.addEventListener(type, () => { if (source === stream && (section !== "plaza" || !view)) run(); });
      };
      connect();
    }
    // The Plaza stream already sends a snapshot followed by ordered deltas.
    // Continue polling if the stream has not supplied a valid snapshot or disconnects.
    const timer = setInterval(() => { if (!snapshotActive.current) run(); }, ms);
    document.addEventListener("visibilitychange", run);
    return () => { detachChoreography(); resync.current = undefined; plazaSnapshot.current = undefined; snapshotActive.current = false; clearInterval(timer); document.removeEventListener("visibilitychange", run); source?.close(); source = undefined; };
  }, [ms, refresh, section, watching]);
  return { data, error, loading, refresh };
}
