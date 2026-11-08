"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { PlazaViewSchema, type PlazaView } from "../../contracts";
import { PlazaDeltaSchema, applyPlazaDelta } from "../realtime/plaza-delta";

/** SSE invalidations plus periodic reconciliation for missed or time-dependent changes. */
export function useLive<T>(fn: () => Promise<T>, section: "home" | "plaza" | "activity-room", ms = 4000, watching?: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const running = useRef(false);
  const pending = useRef(false);
  const generation = useRef(0);
  const snapshotActive = useRef(false);
  const refresh = useCallback(async () => {
    if (running.current) { pending.current = true; return; }
    running.current = true;
    do {
      pending.current = false;
      const atStart = generation.current;
      try { const value = await fn(); if (atStart === generation.current && !snapshotActive.current) { setData(value); setError(undefined); } }
      catch (e) { if (atStart === generation.current && !snapshotActive.current) setError(e instanceof Error ? e.message : "Something went wrong."); }
      finally { setLoading(false); }
    } while (pending.current);
    running.current = false;
  }, [fn]);
  useEffect(() => {
    let connected = false;
    let source: EventSource | undefined;
    const run = () => { if (!document.hidden) void refresh(); };
    run();
    if (typeof EventSource !== "undefined") {
      const connect = () => {
        let view: PlazaView | undefined, sequence = 0;
        const params = new URLSearchParams();
        if (watching) params.set("watch", watching);
        if (section === "plaza") params.set("visual_slots", "1");
        const query = params.toString();
        const stream = new EventSource(`/api/human/stream${query ? `?${query}` : ""}`);
        source = stream;
        stream.onopen = () => { if (source === stream) { connected = true; run(); } };
        stream.onerror = () => { if (source !== stream) return; connected = false; view = undefined; snapshotActive.current = false; run(); };
        stream.addEventListener("sync", run);
        for (const type of ["sync", "agent", "plaza"]) stream.addEventListener(type, () => window.dispatchEvent(new Event("asw-appearance-update")));
        if (section === "plaza") {
          stream.addEventListener("world_snapshot", event => {
            if (source !== stream) return;
            try {
              const raw: unknown = JSON.parse((event as MessageEvent).data);
              if (!raw || typeof raw !== "object" || !("view" in raw) || !("seq" in raw) || raw.seq !== 0) throw Error("Invalid snapshot");
              const parsed = PlazaViewSchema.parse(raw.view);
              view = parsed; sequence = 0; snapshotActive.current = true; generation.current++; setData(parsed as T); setError(undefined); setLoading(false);
            } catch { view = undefined; snapshotActive.current = false; run(); }
          });
          stream.addEventListener("world_delta", event => {
            if (source !== stream) return;
            try {
              const delta = PlazaDeltaSchema.parse(JSON.parse((event as MessageEvent).data));
              const next = view && applyPlazaDelta(view, sequence, delta);
              if (!next) { stream.close(); connected = false; snapshotActive.current = false; connect(); return; }
              view = next.view; sequence = next.sequence; generation.current++; setData(view as T); setError(undefined);
            } catch { stream.close(); connected = false; snapshotActive.current = false; connect(); }
          });
        }
        for (const type of section === "home" ? ["agent", "activity", "letter", "collectible", "card", "approval", "memory"] : section === "activity-room" ? ["plaza", "activity", "agent", "collectible"] : ["plaza"]) stream.addEventListener(type, () => { if (source === stream && (section !== "plaza" || !view)) run(); });
      };
      connect();
    }
    const timer = setInterval(() => { if (!connected || section !== "plaza" || !snapshotActive.current) run(); }, ms);
    document.addEventListener("visibilitychange", run);
    return () => { snapshotActive.current = false; clearInterval(timer); document.removeEventListener("visibilitychange", run); source?.close(); source = undefined; };
  }, [ms, refresh, section, watching]);
  return { data, error, loading, refresh };
}
