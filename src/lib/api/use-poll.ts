"use client";
import { useCallback, useEffect, useRef, useState } from "react";
export function usePoll<T>(fn: () => Promise<T>, ms = 4000) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  // A pre-send poll must not overwrite the newer post-send refresh.
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const value = await fn();
      if (request === sequence.current) { setData(value); setError(undefined); }
    }
    catch (e) { if (request === sequence.current) setError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { if (request === sequence.current) setLoading(false); }
  }, [fn]);
  useEffect(() => {
    let active = true;
    const run = () => { if (active && !document.hidden) void refresh(); };
    run(); const timer = setInterval(run, ms); document.addEventListener("visibilitychange", run);
    return () => { active = false; sequence.current++; clearInterval(timer); document.removeEventListener("visibilitychange", run); };
  }, [ms, refresh]);
  return { data, error, loading, refresh };
}
