export const WAKE_TIMEOUT_MS = 3000;
import { lookup } from "node:dns/promises";
import { request, type RequestOptions } from "node:https";
import { BlockList, isIP } from "node:net";

// Deny special-use ranges, including IPv4-mapped IPv6. IPv6 is restricted to
// global unicast; transition and documentation ranges are excluded as well.
const blocked = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24],
  ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
  ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(address, prefix, "ipv4");
for (const [address, prefix] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) blocked.addSubnet(address, prefix, "ipv6");
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");

export function isPublicWakeAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  if (family === 6) return globalV6.check(address, "ipv6") && !blocked.check(address, "ipv6");
  return false;
}

export function parseWakeUrl(input: string): URL {
  const url = new URL(input);
  if (url.protocol !== "https:" || (url.port && url.port !== "443") || url.username || url.password || url.hash) throw new Error("Invalid wake URL");
  return url;
}

export type WakeAddress = { address: string; family: number };
export async function resolveWakeUrl(input: string, resolve: (hostname: string) => Promise<WakeAddress[]> = hostname => lookup(hostname, { all: true, verbatim: true })): Promise<{ url: URL; address: WakeAddress }> {
  const url = parseWakeUrl(input);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const literalFamily = isIP(host);
  const addresses = literalFamily ? [{ address: host, family: literalFamily }] : await resolve(host);
  if (!addresses.length || addresses.some(item => !isPublicWakeAddress(item.address) || isIP(item.address) !== item.family)) throw new Error("Unsafe wake destination");
  return { url, address: addresses[0] };
}

/** DNS is checked once and the connection is pinned to that IP, preserving TLS hostname validation. */
export async function sendWake(input: string, body: string, signature: { id: string; timestamp: string; signature: string }): Promise<number> {
  const deadline = Date.now() + WAKE_TIMEOUT_MS;
  let dnsTimer: ReturnType<typeof setTimeout> | undefined;
  const { url, address } = await Promise.race([
    resolveWakeUrl(input),
    new Promise<never>((_, reject) => { dnsTimer = setTimeout(() => reject(new Error("Wake DNS timed out")), WAKE_TIMEOUT_MS); }),
  ]).finally(() => clearTimeout(dnsTimer));
  return new Promise((resolve, reject) => {
    const options: RequestOptions & { autoSelectFamily: boolean } = {
      method: "POST", family: address.family, autoSelectFamily: false, headers: { "content-type": "application/json", "webhook-id": signature.id, "webhook-timestamp": signature.timestamp, "webhook-signature": signature.signature },
      lookup: (_hostname, _options, callback) => callback(null, address.address, address.family),
    };
    const req = request(url, options, response => {
      const status = response.statusCode ?? 0;
      // Responses are not needed. Destroy immediately to bound reads and reject redirects.
      response.destroy();
      if (status >= 200 && status < 300) resolve(status);
      else reject(new Error("Wake endpoint rejected delivery"));
    });
    const timer = setTimeout(() => req.destroy(new Error("Wake delivery timed out")), Math.max(0, deadline - Date.now()));
    req.on("close", () => clearTimeout(timer));
    req.on("error", reject);
    req.end(body);
  });
}
