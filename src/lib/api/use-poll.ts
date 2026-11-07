"use client";
import { useCallback, useEffect, useState } from "react";
export function usePoll<T>(fn: () => Promise<T>, ms = 4000) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try { setData(await fn()); setError(undefined); }
    catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setLoading(false); }
  }, [fn]);
  useEffect(() => {
    let active = true;
    const run = () => { if (active && !document.hidden) void refresh(); };
    run(); const timer = setInterval(run, ms); document.addEventListener("visibilitychange", run);
    return () => { active = false; clearInterval(timer); document.removeEventListener("visibilitychange", run); };
  }, [ms, refresh]);
  return { data, error, loading, refresh };
}
