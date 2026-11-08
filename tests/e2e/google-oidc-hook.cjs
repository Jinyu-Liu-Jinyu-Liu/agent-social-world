// Test-only fake OIDC provider. Keys and credentials exist only in this process.
// Preloaded with NODE_OPTIONS before the Next.js test server starts.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createHash, generateKeyPairSync, sign } = require('node:crypto');
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'w145-test-key', use: 'sig', alg: 'RS256' };
const realFetch = globalThis.fetch;
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
globalThis.fetch = async (input, init = {}) => {
  const raw = input instanceof Request ? input.url : String(input);
  if (raw === 'https://accounts.google.com/.well-known/openid-configuration') return Response.json({ issuer: 'https://accounts.google.com', authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth', token_endpoint: 'https://oauth2.googleapis.com/token', jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs' });
  if (raw === 'https://www.googleapis.com/oauth2/v3/certs') return Response.json({ keys: [jwk] });
  if (raw === 'https://oauth2.googleapis.com/token') {
    const fields = new URLSearchParams(String(init.body));
    const [nonce, challenge] = Buffer.from(fields.get('code') ?? '', 'base64url').toString().split(':');
    const verifierHash = createHash('sha256').update(fields.get('code_verifier') ?? '').digest('base64url');
    if (!nonce || challenge !== verifierHash || fields.get('client_id') !== process.env.ASW_GOOGLE_CLIENT_ID || fields.get('client_secret') !== process.env.ASW_GOOGLE_CLIENT_SECRET) return new Response(null, { status: 400 });
    const now = Math.floor(Date.now() / 1000), header = encode({ alg: 'RS256', kid: jwk.kid });
    const claims = encode({ iss: 'https://accounts.google.com', aud: process.env.ASW_GOOGLE_CLIENT_ID, sub: 'w145-synthetic-google-subject', email: 'google-w145@example.test', email_verified: true, name: 'Test human', nonce, iat: now - 5, exp: now + 300 });
    const signature = sign('RSA-SHA256', Buffer.from(`${header}.${claims}`), privateKey).toString('base64url');
    return Response.json({ id_token: `${header}.${claims}.${signature}` });
  }
  const url = new URL(raw);
  if (['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return realFetch(input, init);
  throw new Error('External network disabled in W145 local E2E');
};
