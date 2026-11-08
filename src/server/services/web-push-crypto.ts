import { createCipheriv, createDecipheriv, createECDH, createHash, createPrivateKey, hkdfSync, randomBytes, sign, timingSafeEqual } from "node:crypto";

/** RFC 8291/8292. All subscriptions and generated secrets remain in memory here. */
export type VapidConfig = { publicKey: string; privateKey: string; contact: string };
export type StoredPushSecret = { keyId: string; nonce: string; ciphertext: string; tag: string };
const decode = (value: string) => {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw Error("Invalid base64url");
  const result = Buffer.from(value, "base64url");
  if (result.toString("base64url") !== value) throw Error("Noncanonical base64url");
  return result;
};
export function vapidConfig(env: Record<string, string | undefined> = process.env): VapidConfig | null {
  const publicKey = env.ASW_PUSH_VAPID_PUBLIC_KEY, privateKey = env.ASW_PUSH_VAPID_PRIVATE_KEY, contact = env.ASW_PUSH_CONTACT;
  if (!publicKey || !privateKey || !contact) return null;
  try {
    const pub = decode(publicKey), priv = decode(privateKey), url = new URL(contact);
    if (pub.length !== 65 || pub[0] !== 4 || priv.length !== 32 || !["https:", "mailto:"].includes(url.protocol) || url.username || url.password || url.hash) return null;
    if (url.protocol === "https:" && !url.hostname) return null;
    if (url.protocol === "mailto:" && (!url.pathname.includes("@") || url.search)) return null;
    const curve = createECDH("prime256v1"); curve.setPrivateKey(priv);
    if (!timingSafeEqual(curve.getPublicKey(), pub)) return null;
    return { publicKey, privateKey, contact };
  } catch { return null; }
}
export function vapidAuthorization(config: VapidConfig, endpoint: string, now = Date.now()): string {
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || url.username || url.password || url.hash) throw Error("Invalid push endpoint");
  const pub = decode(config.publicKey), priv = decode(config.privateKey);
  const key = createPrivateKey({ key: { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url"), d: priv.toString("base64url") }, format: "jwk" });
  const header = Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })).toString("base64url");
  const claims = Buffer.from(JSON.stringify({ aud: url.origin, exp: Math.floor(now / 1000) + 12 * 60 * 60, sub: config.contact })).toString("base64url");
  const unsigned = `${header}.${claims}`;
  const signature = sign("sha256", Buffer.from(unsigned), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
  return `vapid t=${unsigned}.${signature}, k=${config.publicKey}`;
}

// Domain separation keeps this at-rest key distinct from VAPID signing and push ECDH keys.
const storageLabel = Buffer.from("agent-social-world:web-push-subscription:v1", "utf8");
function storageKey(config: VapidConfig) { return Buffer.from(hkdfSync("sha256", decode(config.privateKey), Buffer.alloc(0), storageLabel, 32)); }
export function pushKeyId(config: VapidConfig) { return createHash("sha256").update(decode(config.publicKey)).digest("hex"); }
export function pushEndpointHash(endpoint: string) { return createHash("sha256").update(endpoint, "utf8").digest("hex"); }
function storageAad(ownerId: string, endpointHash: string, keyId: string) { return Buffer.from(JSON.stringify(["web-push-v1", ownerId, endpointHash, keyId])); }
export function sealPushSubscription(config: VapidConfig, ownerId: string, endpointHash: string, subscription: string): StoredPushSecret {
  const keyId = pushKeyId(config), nonce = randomBytes(12), cipher = createCipheriv("aes-256-gcm", storageKey(config), nonce);
  cipher.setAAD(storageAad(ownerId, endpointHash, keyId));
  const ciphertext = Buffer.concat([cipher.update(subscription, "utf8"), cipher.final()]);
  return { keyId, nonce: nonce.toString("base64url"), ciphertext: ciphertext.toString("base64url"), tag: cipher.getAuthTag().toString("base64url") };
}
/** Wrong key, altered record, or authentication failure is deliberately indistinguishable. */
export function openPushSubscription(config: VapidConfig, ownerId: string, endpointHash: string, stored: StoredPushSecret): string | null {
  try {
    if (stored.keyId !== pushKeyId(config)) return null;
    const nonce = decode(stored.nonce), tag = decode(stored.tag);
    if (nonce.length !== 12 || tag.length !== 16) return null;
    const decipher = createDecipheriv("aes-256-gcm", storageKey(config), nonce);
    decipher.setAAD(storageAad(ownerId, endpointHash, stored.keyId)); decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(decode(stored.ciphertext)), decipher.final()]).toString("utf8");
  } catch { return null; }
}
export function encryptWebPush(publicKey: string, authSecret: string, payload: Buffer): Buffer {
  const client = decode(publicKey), auth = decode(authSecret);
  if (client.length !== 65 || client[0] !== 4 || auth.length !== 16 || payload.length > 3993) throw Error("Invalid push subscription or payload");
  const curve = createECDH("prime256v1"); curve.generateKeys();
  const server = curve.getPublicKey(), salt = randomBytes(16), secret = curve.computeSecret(client);
  const material = Buffer.from(hkdfSync("sha256", secret, auth, Buffer.concat([Buffer.from("WebPush: info\0"), client, server]), 32));
  const cek = Buffer.from(hkdfSync("sha256", material, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", material, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const encrypted = Buffer.concat([cipher.update(Buffer.concat([payload, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([server.length]), server, encrypted]);
}
