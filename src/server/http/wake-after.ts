import { after } from "next/server";
import { getConnection } from "../db/client";
import { dispatchWakes } from "../services/wake";

/** The queue remains durable if a runtime cannot schedule background work. */
export function scheduleWakeDelivery() {
  try { after(async () => { try { await dispatchWakes(getConnection().db); } catch { /* A later request retries the durable queue. */ } }); } catch { /* Outside a Next request, such as a unit test. */ }
}
