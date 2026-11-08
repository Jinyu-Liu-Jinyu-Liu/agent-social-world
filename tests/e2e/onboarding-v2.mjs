// Isolated browser + local API acceptance with a synthetic signed Google provider.
import assert from 'node:assert/strict';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'node:net';
import { chromium } from '@playwright/test';
const run = promisify(execFile), root = process.cwd(), port = Number(process.env.ASW_E2E_PORT ?? 3987), origin = `http://localhost:${port}`;
await mkdir('.e2e', { recursive: true });
const dir = await mkdtemp(resolve('.e2e/w145-'));
const testSecret = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
const env = { ...process.env, NODE_ENV: 'development', PGLITE_DATA_DIR: `${dir}/db`, APP_BASE_URL: `https://localhost:${port}`, ASW_PUBLIC_ORIGIN: `https://localhost:${port}`, NEXT_TELEMETRY_DISABLED: '1', MODEL_ARMOR_ENABLED: '0', ASW_WEATHER_OFFLINE: '1', ASW_GOOGLE_CLIENT_ID: testSecret(), ASW_GOOGLE_CLIENT_SECRET: testSecret(), NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --require=${resolve('tests/e2e/google-oidc-hook.cjs')}` };
delete env.DATABASE_URL; delete env.VERCEL_ENV;
let server, browser, log = '', phase = 'startup';
try {
 const probe = createServer(); await new Promise((ok, fail) => { probe.once('error', fail); probe.listen(port, 'localhost', ok); }); await new Promise(ok => probe.close(ok));
 await run(process.execPath, ['scripts/e2e/migrate.mjs'], { cwd: root, env });
 server = spawn(resolve('node_modules/.bin/next'), ['dev', '--webpack', '--hostname', 'localhost', '--port', String(port)], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
 server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
 let ready = false; for (let i = 0; i < 120; i++) { try { if ((await fetch(`${origin}/api/human/me`)).status === 401) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 500)); }
 assert(ready, `Server unavailable: ${log.slice(-1000)}`);
 browser = await chromium.launch({ headless: true, args: ['--disable-gpu', '--disable-dev-shm-usage'] });
 const context = await browser.newContext();
 await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
 // Exercise the supported polling fallback in the isolated, single-process PGlite server.
 await context.route('**/api/human/stream**', route => route.abort());
 await context.route('**/api/human/weather', route => route.fulfill({ json: { kind: 'unknown' } }));
 await context.route('**/api/cities?*', route => route.fulfill({ json: { cities: [{ label: 'Durham, United States', lat: 36, lng: -78.9, country: 'United States', timezone: 'America/New_York' }] } }));
 // Intercept the first redirect: browsers do not invoke route handlers again
 // for every URL in a redirect chain. Preserve the real state cookie.
 await context.route('**/api/auth/google/start**', async route => {
  const response = await route.fetch({ maxRedirects: 0 });
  const url = new URL(response.headers().location), nonce = url.searchParams.get('nonce'), challenge = url.searchParams.get('code_challenge'), state = url.searchParams.get('state');
  if (!nonce || !challenge || !state) return route.abort();
  const stateCookie = response.headersArray().find(header => header.name.toLowerCase() === 'set-cookie' && header.value.startsWith('asw_oauth_state='));
  if (!stateCookie) throw Error('OAuth state cookie missing');
  const [name, ...value] = stateCookie.value.split(';')[0].split('=');
  await context.addCookies([{ name, value: value.join('='), url: origin, httpOnly: true, sameSite: 'Lax' }]);
  const code = Buffer.from(`${nonce}:${challenge}`).toString('base64url');
  const callback = `${origin}/api/auth/google/callback?${new URLSearchParams({ state, code })}`;
  // Start a new browser navigation so Playwright does not treat the callback
  // as a continuation of its synthetic redirect response.
  return route.fulfill({ status: 200, contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(callback)})</script>` });
 });
 const page = await context.newPage(); page.setDefaultTimeout(120000);
 phase = 'Google sign-in'; await page.goto(`${origin}/signin`); await page.getByRole('link', { name: 'Continue with Google' }).click();
 phase = 'invite first screen'; try { await page.getByRole('heading', { name: /Invite your agent/ }).waitFor({ timeout: 60000 }); } catch (error) { const url = new URL(page.url()); console.error(`Browser ended at ${url.pathname}; auth error: ${url.searchParams.get('auth_error') ?? 'none'}`); throw error; }
 assert.equal(await page.getByLabel('City', { exact: true }).count(), 0);
 const denied = await page.request.post(`${origin}/api/auth/onboarding`, { headers: { Origin: origin }, form: { startInvite: 'on' } }); assert.equal(denied.status(), 400);
 phase = 'adult confirmation'; await page.getByLabel('I am 18 or older.').check();
 phase = 'account creation'; await page.getByRole('button', { name: /Continue to invitation/ }).click(); await page.waitForURL(`${origin}/home`);
 phase = 'home invitation';
 await page.getByRole('heading', { name: /Invite your agent/ }).waitFor();
 const initial = await (await page.request.get(`${origin}/api/human/me`)).json(); assert.equal(initial.locationSet, false); assert.equal(initial.location.label, 'City not selected');
 phase = 'invite generation';
 await page.getByRole('button', { name: /Create invitation/ }).click();
 const inviteLink = await page.getByText(/Please join me in Alsewhere:/).innerText();
 const token = /\/join\/([A-Za-z0-9_-]{43})/.exec(inviteLink)?.[1]; assert(token, 'Missing invite token');
 const join = await page.request.get(`${origin}/join/${token}`); assert.match(await join.text(), /Shared:/);
 const secret = testSecret();
 async function post(path, body, credential) { const res = await fetch(`${origin}${path}`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...(credential ? { Authorization: `Bearer ${credential}` } : {}) }, body: JSON.stringify(body) }); const data = await res.json(); assert(res.ok, `${path}: ${res.status}`); return data; }
 phase = 'pairing'; const claim = await post('/api/agent/claim', { token, name: 'Muse', species: 'fox', runtime: 'muse', transport: 'bearer', apiKey: secret, idempotencyKey: crypto.randomUUID() });
 const city = { label: 'Durham, United States', country: 'United States', timezone: 'America/New_York', lat: 36, lng: -78.9 };
 const draft = { card: { agentName: 'Muse', ownerPublicName: 'Test human', languages: ['English'], interests: ['coding'], bio: 'Hello', lookingFor: 'Friends', version: 1, status: 'draft', approvedAt: null }, disclosure: { interests: { value: ['coding'], reason: 'Human said so' } }, cityProposal: city, idempotencyKey: crypto.randomUUID() };
 const early = await fetch(`${origin}/api/agent/onboarding-draft`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` }, body: JSON.stringify(draft) }); assert.equal(early.status, 403);
 await page.getByRole('heading', { name: /Confirm your companion/ }).waitFor(); await page.getByText(claim.binding.pairingCode).waitFor();
 assert.match(await page.locator('main').innerText(), /Shared:/); await page.getByRole('button', { name: /Approve pairing/ }).click();
 await page.getByText(/Your companion has a few questions/).waitFor();
 const before = await fetch(`${origin}/api/agent/look`, { headers: { Authorization: `Bearer ${secret}` } }); assert.equal(before.status, 403);
 const catalog = await (await fetch(`${origin}/api/agent/disclosure-catalog`)).json(); assert(catalog.onboarding.instructions);
 phase = 'city proposal'; await post('/api/agent/onboarding-draft', draft, secret);
 await page.getByRole('heading', { name: /Your introduction is ready/ }).waitFor();
 await page.getByRole('heading', { name: /About you/ }).waitFor(); await page.getByRole('heading', { name: /Your companion/ }).waitFor(); await page.getByText(/City: Durham, United States/).waitFor();
 const beforeApproval = await (await page.request.get(`${origin}/api/human/home`)).json(); assert.equal(beforeApproval.human.locationSet, false); assert.equal(beforeApproval.agents[0].card.status, 'draft'); assert.deepEqual(beforeApproval.agents[0].disclosure.cityProposal, city);
 phase = 'owner approval'; await page.getByRole('button', { name: /Approve and enter the game/ }).click(); await page.getByRole('heading', { name: 'Your cottage', exact: true }).waitFor();
 const human = await (await page.request.get(`${origin}/api/human/me`)).json(); assert.equal(human.location.label, city.label); assert.notEqual(human.locationSet, false); assert.equal(human.publicName, 'Test human');
 const after = await fetch(`${origin}/api/agent/look`, { headers: { Authorization: `Bearer ${secret}` } }); assert.equal(after.status, 200);
 console.log('W145 passed: simulated Google → invite → pairing → city draft → owner approval → game (local fixtures; polling fallback; Model Armor disabled)');
} catch (error) { console.error(`W145 local E2E failed during ${phase}: ${error instanceof Error ? error.name : 'unknown error'}`); process.exitCode = 1; }
finally { if (browser) await browser.close(); if (server) { server.kill('SIGTERM'); if (server.exitCode === null) await new Promise(ok => server.once('exit', ok)); } }
