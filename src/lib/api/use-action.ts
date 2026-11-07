"use client";
import { useRef, useState } from "react";
import { ApiError, key } from "./client";

type Action = (idempotencyKey: string) => Promise<unknown>;
export function useAction(onSuccess?: () => void) {
 const pending = useRef<{ action: Action; id: string } | null>(null);
 const busyRef = useRef(false);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState("");
 const [retryable, setRetryable] = useState(false);
 async function execute(intent: { action: Action; id: string }) {
  if (busyRef.current) return;
  busyRef.current = true; setBusy(true); setError("");
  try { await intent.action(intent.id); pending.current = null; setRetryable(false); onSuccess?.(); }
  catch (e) {
   const retry = e instanceof ApiError && e.retryable;
   if (!retry) pending.current = null;
   setRetryable(retry); setError(e instanceof Error ? e.message : "Request failed.");
  } finally { busyRef.current = false; setBusy(false); }
 }
 function start(action: Action) {
  if (pending.current || busyRef.current) return;
  const intent = { action, id: key() }; pending.current = intent; void execute(intent);
 }
 function retry() { if (pending.current) void execute(pending.current); }
 return { start, retry, error, retryable, busy };
}
