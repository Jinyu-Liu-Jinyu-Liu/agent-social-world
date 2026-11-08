import { after } from "next/server";
import { getConnection } from "../db/client";
import { dispatchWakes } from "../services/wake";
import { dispatchOwnerPush } from "../services/web-push";

/** The queue remains durable if a runtime cannot schedule background work. */
export function scheduleWakeDelivery() {
  try { after(async () => { try { const db = getConnection().db; await Promise.allSettled([dispatchWakes(db), dispatchOwnerPush(db)]); } catch { /* A later request retries. */ } }); } catch { /* Outside a Next request, such as a unit test. */ }
}
