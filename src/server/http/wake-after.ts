import { after } from "next/server";
import { getConnection } from "../db/client";
import { dispatchWakes } from "../services/wake";
import { withRequestDeadline } from "./request-deadline";

/** The queue remains durable if a runtime cannot schedule background work. */
export function scheduleWakeDelivery() {
  try { after(async () => {
    const signal = AbortSignal.timeout(5000);
    try { await withRequestDeadline(() => dispatchWakes(getConnection().db, { signal }), 5000); } catch { /* A later request retries the durable queue. */ }
  }); } catch { /* Outside a Next request, such as a unit test. */ }
}
