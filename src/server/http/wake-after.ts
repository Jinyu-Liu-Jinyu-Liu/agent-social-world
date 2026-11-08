import { after } from "next/server";
import { getConnection } from "../db/client";
import { dispatchWakes } from "../services/wake";
import { withRequestDeadline } from "./request-deadline";
import { dispatchOwnerPush } from "../services/web-push";

/** Durable queues are retried by a later request if scheduling fails. */
export function scheduleWakeDelivery() {
  try { after(async () => {
    const signal = AbortSignal.timeout(5000);
    try { const db = getConnection().db; await withRequestDeadline(() => Promise.allSettled([dispatchWakes(db, { signal }), dispatchOwnerPush(db)]), 5000); } catch { /* A later request retries. */ }
  }); } catch { /* Outside a Next request, such as a unit test. */ }
}
