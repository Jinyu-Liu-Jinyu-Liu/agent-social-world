import { request, type RequestOptions } from "node:https";
import { resolveWakeUrl } from "./wake-transport";

const TIMEOUT_MS = 3000;
/** The destination is public, DNS-pinned and TLS-validated; redirects are never followed. */
export async function sendWebPush(endpoint: string, authorization: string, body: Buffer, ttlSeconds = 3600): Promise<number> {
  const deadline = Date.now() + TIMEOUT_MS;
  let dnsTimer: ReturnType<typeof setTimeout> | undefined;
  const destination = await Promise.race([
    resolveWakeUrl(endpoint),
    new Promise<never>((_, reject) => { dnsTimer = setTimeout(() => reject(Error("Push DNS timed out")), TIMEOUT_MS); }),
  ]).finally(() => clearTimeout(dnsTimer));
  return new Promise((resolve, reject) => {
    const options: RequestOptions & { autoSelectFamily: boolean } = {
      method: "POST", family: destination.address.family, autoSelectFamily: false,
      lookup: (_hostname, _options, callback) => callback(null, destination.address.address, destination.address.family),
      headers: { authorization, "content-encoding": "aes128gcm", "content-type": "application/octet-stream", "content-length": String(body.length), ttl: String(ttlSeconds), urgency: "normal" },
    };
    const req = request(destination.url, options, response => { const status = response.statusCode ?? 0; response.destroy(); resolve(status); });
    const timer = setTimeout(() => req.destroy(Error("Push delivery timed out")), Math.max(0, deadline - Date.now()));
    req.on("close", () => clearTimeout(timer)); req.on("error", reject); req.end(body);
  });
}
