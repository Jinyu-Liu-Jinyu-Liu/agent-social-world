import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';

const target = new URL(process.env.ASW_E2E_ORIGIN || 'https://agent-social-world.vercel.app');
if (target.protocol !== 'https:' || target.username || target.password || target.pathname !== '/' || target.search || target.hash) {
  throw new Error('ASW_E2E_ORIGIN must be an HTTPS origin');
}
const origin = target.origin;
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
  assert.equal(body.publicOrigin, origin); assert.equal(body.ok, true); assert.equal(body.dbOk, true); assert.equal(body.db, 'postgres');
});
for (const [path, contentType] of [['/skill.md', /text\/markdown|text\/plain/i], ['/install.sh', /text\/(plain|x-shellscript)|application\/(x-sh|octet-stream)/i], ['/asw', /text\/(plain|x-shellscript)|application\/(x-sh|octet-stream)/i]]) {
  await check(`${path}: content type and nonempty`, async () => {
    const r = await get(path); assert.equal(r.status, 200); assert.match(r.headers.get('content-type') ?? '', contentType); assert.ok((await r.text()).trim());
  });
}
await check('invalid join: repeatable visible expired state', async () => {
  process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('.e2e/browsers');
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--disable-gpu', '--disable-dev-shm-usage'] });
  try {
    const page = await browser.newPage();
    const path = `/join/${randomBytes(32).toString('base64url')}`;
    for (let i = 0; i < 2; i++) {
      const response = await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
      assert.ok([200, 404].includes(response.status()), `status ${response.status()}`);
      await page.getByText(/invalid or expired/i).waitFor({ state: 'visible', timeout: 10000 });
    }
  } finally { await browser.close(); }
});
await check('play: sign in required', async () => {
  const r = await get('/play'); const body = await r.text(); assert.ok([200, 401].includes(r.status), `status ${r.status}`); assert.ok(/sign.?in|session required|authentication (?:is )?required|not connected yet/i.test(body), 'missing sign-in-required state');
});
await check('MCP: unauthenticated challenge', async () => {
  const r = await get('/api/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) });
  assert.equal(r.status, 401); assert.match(r.headers.get('www-authenticate') ?? '', /bearer/i);
});
await check('home: sign-in redirect', async () => {
  const r = await get('/home'); assert.ok([301, 302, 303, 307, 308].includes(r.status), `status ${r.status}`); assert.match(r.headers.get('location') ?? '', /sign.?in/i);
});
if (failures) { console.error(`${failures} smoke checks failed`); process.exitCode = 1; }
