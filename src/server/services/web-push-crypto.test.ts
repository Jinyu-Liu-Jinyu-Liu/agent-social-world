import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } from "node:crypto";
import { expect, test } from "vitest";
import { encryptWebPush, openPushSubscription, pushEndpointHash, sealPushSubscription, vapidAuthorization, vapidConfig } from "./web-push-crypto";

test("VAPID requires valid matching keys and subject and signs the endpoint origin", () => {
  const keys = createECDH("prime256v1"); keys.generateKeys();
  const env = { ASW_PUSH_VAPID_PUBLIC_KEY: keys.getPublicKey().toString("base64url"), ASW_PUSH_VAPID_PRIVATE_KEY: keys.getPrivateKey().toString("base64url"), ASW_PUSH_CONTACT: "mailto:operator@example.test" };
  expect(vapidConfig({})).toBeNull();
  expect(vapidConfig({ ...env, ASW_PUSH_CONTACT: "http://insecure.example.test" })).toBeNull();
  expect(vapidConfig({ ...env, ASW_PUSH_VAPID_PRIVATE_KEY: randomBytes(32).toString("base64url") })).toBeNull();
  const config = vapidConfig(env); if (!config) throw Error("config rejected");
  const authorization = vapidAuthorization(config, "https://push.example.test/subscription");
  const match = /^vapid t=([^,]+), k=(.+)$/.exec(authorization); if (!match) throw Error("invalid header");
  const [header, body, signature] = match[1].split(".");
  expect(JSON.parse(Buffer.from(body, "base64url").toString())).toMatchObject({ aud: "https://push.example.test", sub: env.ASW_PUSH_CONTACT });
  const pub = keys.getPublicKey();
  const verifyKey = createPublicKey({ key: { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") }, format: "jwk" });
  expect(verify("sha256", Buffer.from(`${header}.${body}`), { key: verifyKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url"))).toBe(true);
});

test("subscription ciphertext is bound to owner, endpoint and VAPID key", () => {
  const curve = createECDH("prime256v1"); curve.generateKeys();
  const config = vapidConfig({ ASW_PUSH_VAPID_PUBLIC_KEY: curve.getPublicKey().toString("base64url"), ASW_PUSH_VAPID_PRIVATE_KEY: curve.getPrivateKey().toString("base64url"), ASW_PUSH_CONTACT: "https://example.test/contact" });
  if (!config) throw Error("config rejected");
  const endpoint = `https://push.example.test/${randomBytes(20).toString("base64url")}`, endpointHash = pushEndpointHash(endpoint);
  const secret = JSON.stringify({ endpoint, auth: randomBytes(16).toString("base64url") });
  const record = sealPushSubscription(config, "hum_a", endpointHash, secret);
  expect(JSON.stringify(record)).not.toContain(endpoint);
  expect(openPushSubscription(config, "hum_a", endpointHash, record)).toBe(secret);
  expect(openPushSubscription(config, "hum_other", endpointHash, record)).toBeNull();
  expect(openPushSubscription(config, "hum_a", pushEndpointHash("https://other.example.test/"), record)).toBeNull();
  const tampered = Buffer.from(record.ciphertext, "base64url"); tampered[0] ^= 1;
  expect(openPushSubscription(config, "hum_a", endpointHash, { ...record, ciphertext: tampered.toString("base64url") })).toBeNull();
  const other = createECDH("prime256v1"); other.generateKeys();
  expect(openPushSubscription({ ...config, publicKey: other.getPublicKey().toString("base64url"), privateKey: other.getPrivateKey().toString("base64url") }, "hum_a", endpointHash, record)).toBeNull();
});

test("encrypted Web Push payload decrypts with the subscriber's independent key", () => {
  const client = createECDH("prime256v1"); client.generateKeys();
  const auth = randomBytes(16), plaintext = Buffer.from('{"title":"New activity"}');
  const record = encryptWebPush(client.getPublicKey().toString("base64url"), auth.toString("base64url"), plaintext);
  const salt = record.subarray(0, 16), recordSize = record.readUInt32BE(16), keySize = record[20];
  expect(recordSize).toBe(4096); expect(keySize).toBe(65);
  const server = record.subarray(21, 21 + keySize), encrypted = record.subarray(21 + keySize);
  const shared = client.computeSecret(server);
  const material = Buffer.from(hkdfSync("sha256", shared, auth, Buffer.concat([Buffer.from("WebPush: info\0"), client.getPublicKey(), server]), 32));
  const key = Buffer.from(hkdfSync("sha256", material, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", material, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const decipher = createDecipheriv("aes-128-gcm", key, nonce); decipher.setAuthTag(encrypted.subarray(-16));
  expect(Buffer.concat([decipher.update(encrypted.subarray(0, -16)), decipher.final()])).toEqual(Buffer.concat([plaintext, Buffer.from([2])]));
  expect(() => encryptWebPush(client.getPublicKey().toString("base64url"), "bad", plaintext)).toThrow();
});
