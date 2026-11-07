// Explicitly test-only: preload into the isolated Next.js child process.
import { createHash, generateKeyPairSync, sign } from "node:crypto";
if (process.env.ASW_FAKE_OIDC !== "1" || process.env.NODE_ENV !== "development") throw Error("Fake OIDC requires the isolated development harness");
const realFetch = globalThis.fetch;
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "fake", use: "sig", alg: "RS256" };
const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
globalThis.fetch = async (input, init) => {
  const url = String(input);
  if (url === "https://accounts.google.com/.well-known/openid-configuration") return Response.json({ issuer: "https://accounts.google.com", authorization_endpoint: "https://accounts.google.com/o/oauth2/v2/auth", token_endpoint: "https://oauth2.googleapis.com/token", jwks_uri: "https://www.googleapis.com/oauth2/v3/certs" });
  if (url === "https://www.googleapis.com/oauth2/v3/certs") return Response.json({ keys: [jwk] });
  if (url === "https://oauth2.googleapis.com/token") {
    const body = new URLSearchParams(String(init?.body));
    const data = JSON.parse(Buffer.from(body.get("code"), "base64url").toString());
    if (createHash("sha256").update(body.get("code_verifier")).digest("base64url") !== data.challenge || body.get("redirect_uri") !== "https://localhost:5800/api/auth/google/callback") return Response.json({ error: "invalid_grant" }, { status: 400 });
    const now = Math.floor(Date.now() / 1000);
    const header = encode({ alg: "RS256", kid: "fake" });
    const payload = encode({ iss: "https://accounts.google.com", sub: data.mode === "existing" ? "existing-sub" : `subject-${data.mode}`, aud: data.mode === "audience" ? "wrong" : "fake-client", nonce: data.mode === "nonce" ? "wrong" : data.nonce, iat: now - 1, exp: data.mode === "expired" ? now - 1 : now + 300, email: data.mode === "existing" ? "existing@example.test" : "new@example.test", email_verified: data.mode !== "unverified", name: "Example Person" });
    return Response.json({ id_token: `${header}.${payload}.${sign("RSA-SHA256", Buffer.from(`${header}.${payload}`), privateKey).toString("base64url")}` });
  }
  return realFetch(input, init);
};
