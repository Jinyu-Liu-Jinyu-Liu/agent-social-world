"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/** SSE invalidations, with the existing four-second polling cadence during disconnects. */
export function useLive<T>(fn: () => Promise<T>, section: "home" | "plaza" | "activity-room", ms = 4000, watching?: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const running = useRef(false);
  const pending = useRef(false);
  const refresh = useCallback(async () => {
    if (running.current) { pending.current = true; return; }
    running.current = true;
    do {
      pending.current = false;
      try { setData(await fn()); setError(undefined); }
      catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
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
      source = new EventSource(watching ? `/api/human/stream?watch=${encodeURIComponent(watching)}` : "/api/human/stream");
      source.onopen = () => { connected = true; };
      source.onerror = () => { connected = false; run(); };
      source.addEventListener("sync", run);
      for (const type of ["sync", "agent", "plaza"]) source.addEventListener(type, () => window.dispatchEvent(new Event("asw-appearance-update")));
      for (const type of section === "home" ? ["agent", "activity", "letter", "collectible", "card", "approval", "memory"] : section === "activity-room" ? ["plaza", "activity", "agent", "collectible"] : ["plaza"]) source.addEventListener(type, run);
    }
    const timer = setInterval(() => { if (!connected || section === "activity-room") run(); }, ms);
    document.addEventListener("visibilitychange", run);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", run); source?.close(); };
  }, [ms, refresh, section, watching]);
  return { data, error, loading, refresh };
}
