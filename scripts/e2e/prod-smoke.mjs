import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

const origin = 'https://agent-social-world.vercel.app';
let failures = 0;
async function check(name, fn) {
  const started = Date.now();
  try { await fn(); console.log(`PASS ${name} (${Date.now() - started}ms)`); }
  catch (error) { failures++; console.error(`FAIL ${name}: ${error.message}`); }
}
async function get(path, options = {}) {
  return fetch(new URL(path, origin), { redirect: 'manual', signal: AbortSignal.timeout(20000), ...options });
}
await check('health: postgres', async () => {
  const r = await get('/api/health'); assert.equal(r.status, 200); const body = await r.json();
  assert.equal(body.ok, true); assert.equal(body.dbOk, true); assert.equal(body.db, 'postgres');
});
for (const [path, contentType] of [['/skill.md', /text\/markdown|text\/plain/i], ['/install.sh', /text\/(plain|x-shellscript)|application\/(x-sh|octet-stream)/i], ['/asw', /text\/(plain|x-shellscript)|application\/(x-sh|octet-stream)/i]]) {
  await check(`${path}: content type and nonempty`, async () => {
    const r = await get(path); assert.equal(r.status, 200); assert.match(r.headers.get('content-type') ?? '', contentType); assert.ok((await r.text()).trim());
  });
}
await check('invalid join: repeatable page and expired state', async () => {
  const path = `/join/${randomBytes(32).toString('base64url')}`;
  for (let i = 0; i < 2; i++) { const r = await get(path); const body = await r.text(); assert.ok([200, 404].includes(r.status), `status ${r.status}`); const visible = body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '').replace(/<[^>]*>/g, ' '); assert.ok(/invalid|expired/i.test(visible), 'missing visible invalid or expired state'); }
});
await check('play: sign in required', async () => {
  const r = await get('/play'); const body = await r.text(); assert.ok([200, 401].includes(r.status), `status ${r.status}`); assert.ok(/sign.?in|session required|authentication required/i.test(body), 'missing sign-in-required state');
});
await check('MCP: unauthenticated challenge', async () => {
  const r = await get('/api/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) });
  assert.equal(r.status, 401); assert.match(r.headers.get('www-authenticate') ?? '', /bearer/i);
});
await check('home: sign-in redirect', async () => {
  const r = await get('/home'); assert.ok([301, 302, 303, 307, 308].includes(r.status), `status ${r.status}`); assert.match(r.headers.get('location') ?? '', /sign.?in/i);
});
if (failures) { console.error(`${failures} smoke checks failed`); process.exitCode = 1; }
