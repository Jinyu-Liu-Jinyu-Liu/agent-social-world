import { AsyncLocalStorage } from "node:async_hooks";

type Stage = "armor_oidc" | "armor_sts" | "armor_impersonation" | "armor_sanitize";
const timings = new AsyncLocalStorage<string[]>();

/** Records only stage names and durations; never request or response data. */
export async function timedArmorStage<T>(stage: Stage, operation: () => Promise<T>): Promise<T> {
  const started = performance.now();
  try { return await operation(); }
  finally {
    const duration = Math.max(0, performance.now() - started).toFixed(1);
    timings.getStore()?.push(`${stage};dur=${duration}`);
    if (process.env.MODEL_ARMOR_DEBUG === "1") console.debug(`[model-armor] ${stage} ${duration}ms`);
  }
}

export async function withArmorTiming(operation: () => Promise<Response>): Promise<Response> {
  const entries: string[] = [];
  return timings.run(entries, async () => {
    const response = await operation();
    if (entries.length) {
      const headers = new Headers(response.headers);
      const previous = headers.get("Server-Timing");
      headers.set("Server-Timing", [previous, ...entries].filter(Boolean).join(", "));
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }
    return response;
  });
}
