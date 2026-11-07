import { lookup } from "node:dns/promises";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { oauthClients } from "../db/schema";
import type { Db } from "../db/client";
import { hash, OAuthError, secret, validRedirect } from "./common";

const metadataSchema = z.object({
  client_name: z.string().min(1).max(120).default("MCP application"),
  redirect_uris: z.array(z.string().refine(validRedirect)).min(1).max(10),
  token_endpoint_auth_method: z.literal("none").default("none"),
  // Match redirect count and metadata URL size limits while allowing extension grant URIs.
  grant_types: z.array(z.string().min(1).max(2048)).min(1).max(10).default(["authorization_code"]),
  response_types: z.array(z.literal("code")).length(1).default(["code"]),
  client_id: z.string().optional(),
  client_secret: z.never().optional(), client_secret_expires_at: z.never().optional(),
});
export type Client = typeof oauthClients.$inferSelect;
export function parseMetadata(input: unknown) {
  const parsed = metadataSchema.safeParse(input);
  if (!parsed.success || !parsed.data.grant_types.includes("authorization_code")) throw new OAuthError("invalid_client_metadata");
  // Canonicalize the supported set before persistence and registration hashing.
  const grant_types = ["authorization_code", "refresh_token"].filter(type => parsed.data.grant_types.includes(type));
  return { ...parsed.data, grant_types };
}
export async function registerClient(db: Db, input: unknown): Promise<Client> {
  const metadata = parseMetadata(input);
  const registrationHash = hash(JSON.stringify([metadata.client_name, metadata.redirect_uris, metadata.grant_types]));
  // Public-client metadata has no secret. Identical retries reuse the registration.
  await db.insert(oauthClients).values({ id: `asw_client_${secret()}`, name: metadata.client_name, redirectUris: metadata.redirect_uris, grantTypes: metadata.grant_types, registrationHash }).onConflictDoNothing();
  const [client] = await db.select().from(oauthClients).where(eq(oauthClients.registrationHash, registrationHash));
  return client;
}
export function publicIPv4(address: string): boolean {
  if (isIP(address) !== 4) return false;
  const [a, b] = address.split(".").map(Number);
  // IANA non-public, documentation, benchmarking, link-local and multicast ranges.
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 0 || b === 168)) || (a === 198 && (b === 18 || b === 19 || b === 51)) || (a === 203 && b === 0));
}
export function metadataUrl(value: string): URL {
  try {
    const url = new URL(value);
    // Check the original path too: URL parsing normalizes dot segments away.
    const rawPath = value.slice(value.indexOf("://") + 3).replace(/^[^/]*\//, "/").split(/[?#]/)[0];
    if (value.length > 2048 || value.includes("\\") || url.protocol !== "https:" || url.pathname === "/" || url.username || url.password || url.hash || url.search || (url.port && url.port !== "443") || isIP(url.hostname) || url.hostname.endsWith(".") || rawPath.split("/").some(s => [".", ".."].includes(decodeURIComponent(s)))) throw Error();
    return url;
  } catch { throw new OAuthError("invalid_client"); }
}
/** No redirects, cookies, auth headers, compression or DNS rebinding; 16KiB / 5s cap. */
export async function fetchMetadata(value: string): Promise<unknown> {
  const url = metadataUrl(value);
  let addresses;
  try { addresses = await lookup(url.hostname, { all: true, family: 4 }); } catch { throw new OAuthError("invalid_client"); }
  if (!addresses.length || addresses.some(a => !publicIPv4(a.address))) throw new OAuthError("invalid_client");
  return new Promise((resolve, reject) => {
    const fail = () => reject(new OAuthError("invalid_client"));
    const req = httpsRequest({ hostname: addresses[0].address, family: 4, servername: url.hostname, port: 443, path: `${url.pathname}${url.search}`, method: "GET", agent: false, headers: { Host: url.host, Accept: "application/json" } }, response => {
      if (response.statusCode !== 200 || !/^application\/(?:[a-z0-9.+-]+\+)?json(?:;|$)/i.test(response.headers["content-type"] ?? "")) { response.destroy(); fail(); return; }
      const chunks: Buffer[] = []; let size = 0;
      response.on("data", (chunk: Buffer) => { size += chunk.length; if (size > 16_384) { response.destroy(); fail(); } else chunks.push(chunk); });
      response.on("error", fail);
      response.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch { fail(); } });
    });
    // Absolute deadline includes a slow body; no socket-activity extension.
    const timer = setTimeout(() => { req.destroy(); fail(); }, 5000);
    req.on("close", () => clearTimeout(timer)); req.on("error", fail); req.end();
  });
}
export async function resolveClient(db: Db, clientId: string, load = fetchMetadata): Promise<Client> {
  const [cached] = await db.select().from(oauthClients).where(eq(oauthClients.id, clientId));
  if (cached && (!cached.metadataExpiresAt || cached.metadataExpiresAt > new Date())) return cached;
  metadataUrl(clientId);
  const document = await load(clientId);
  // CIMD requires an explicit display name; DCR's default is not applicable.
  if (!document || typeof document !== "object" || !("client_name" in document) || typeof document.client_name !== "string") throw new OAuthError("invalid_client_metadata");
  const metadata = parseMetadata(document);
  if (metadata.client_id !== clientId) throw new OAuthError("invalid_client");
  const [client] = await db.insert(oauthClients).values({ id: clientId, name: metadata.client_name, redirectUris: metadata.redirect_uris, grantTypes: metadata.grant_types, metadataExpiresAt: new Date(Date.now() + 300_000) })
    .onConflictDoUpdate({ target: oauthClients.id, set: { name: metadata.client_name, redirectUris: metadata.redirect_uris, grantTypes: metadata.grant_types, metadataExpiresAt: new Date(Date.now() + 300_000) } }).returning();
  return client;
}
