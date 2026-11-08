// Isolated browser + real local API acceptance; no deployed service is touched.
import assert from 'node:assert/strict';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'node:net';
import { chromium } from '@playwright/test';
const run = promisify(execFile), root = process.cwd(), port = Number(process.env.ASW_E2E_PORT ?? 3987), origin = `http://127.0.0.1:${port}`;
await mkdir('.e2e', { recursive: true });
const dir = await mkdtemp(resolve('.e2e/w145-'));
const env = { ...process.env, NODE_ENV: 'development', PGLITE_DATA_DIR: `${dir}/db`, APP_BASE_URL: `https://localhost:${port}`, NEXT_TELEMETRY_DISABLED: '1', MODEL_ARMOR_ENABLED: '0' };
delete env.DATABASE_URL; delete env.VERCEL_ENV;
let server, browser, log = '';
try {
 const probe = createServer(); await new Promise((ok, fail) => { probe.once('error', fail); probe.listen(port, '127.0.0.1', ok); }); await new Promise(ok => probe.close(ok));
 await run(process.execPath, ['scripts/e2e/migrate.mjs'], { cwd: root, env });
 server = spawn(resolve('node_modules/.bin/next'), ['dev', '--webpack', '--hostname', '127.0.0.1', '--port', String(port)], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
 server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
 let ready = false; for (let i = 0; i < 120; i++) { try { if ((await fetch(`${origin}/api/human/me`)).status === 401) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 500)); }
 assert(ready, `Server unavailable: ${log.slice(-1500)}`);
 browser = await chromium.launch({ headless: true, args: ['--disable-gpu', '--disable-dev-shm-usage'] });
 const context = await browser.newContext();
 await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
 await context.route('**/api/human/weather', route => route.fulfill({ json: { kind: 'unknown' } }));
 await context.route('**/api/cities?*', route => route.fulfill({ json: { cities: [{ label: 'Durham, United States', lat: 36, lng: -78.9, country: 'United States', timezone: 'America/New_York' }] } }));
 let page = await context.newPage(); page.setDefaultTimeout(60000);
 const email = `${crypto.randomUUID()}@example.test`;
 await page.goto(`${origin}/signup`);
 await page.getByLabel('Email').fill(email); await page.getByLabel('Password').fill('a-valid-test-password');
 await page.getByLabel('Public name').fill('Test human'); await page.getByLabel('City', { exact: true }).fill('Durham'); await page.getByRole('button', { name: 'Find city' }).click(); await page.getByLabel('Select a city').selectOption('0'); await page.getByLabel('I am 18 or older.').check(); await page.getByRole('button', { name: 'Sign up', exact: true }).click();
 await page.getByRole('heading', { name: /Invite your agent/ }).waitFor();
 const signedOut = await page.evaluate(async () => (await fetch('/api/human/signout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idempotencyKey: crypto.randomUUID() }) })).ok); assert(signedOut); await page.close(); page = await context.newPage(); page.setDefaultTimeout(60000);
 await page.goto(`${origin}/signin`); await page.getByLabel('Email').fill(email); await page.getByLabel('Password').fill('a-valid-test-password'); await page.getByRole('button', { name: 'Sign in', exact: true }).click();
 await page.getByRole('heading', { name: /Invite your agent/ }).waitFor();
 await page.getByRole('button', { name: /Create invitation/ }).click();
 const inviteLink = await page.getByText(/Please join me in Agent Social World:/).innerText();
 const token = /\/join\/([A-Za-z0-9_-]{43})/.exec(inviteLink)?.[1]; assert(token, 'Missing invite token');
 const join = await page.request.get(`${origin}/join/${token}`); assert.match(await join.text(), /会分享什么/);
 const secret = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
 async function post(path, body, credential) { const res = await fetch(`${origin}${path}`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...(credential ? { Authorization: `Bearer ${credential}` } : {}) }, body: JSON.stringify(body) }); const data = await res.json(); assert(res.ok, `${path}: ${res.status} ${JSON.stringify(data)}`); return data; }
 const claim = await post('/api/agent/claim', { token, name: 'Muse', species: 'fox', runtime: 'muse', transport: 'bearer', apiKey: secret, idempotencyKey: crypto.randomUUID() });
 await page.getByRole('heading', { name: /Confirm pairing/ }).waitFor(); await page.getByText(claim.binding.pairingCode).waitFor();
 assert.match(await page.locator('main').innerText(), /Shared:/); await page.getByRole('button', { name: /Approve pairing/ }).click();
 await page.getByText(/Please go back to your agent/).waitFor();
 const catalog = await (await fetch(`${origin}/api/agent/disclosure-catalog`)).json(); assert(catalog.onboarding.instructions);
 await post('/api/agent/onboarding-draft', { card: { agentName: 'Muse', ownerPublicName: 'Test human', languages: ['English'], interests: ['coding'], bio: 'Hello', lookingFor: 'Friends', version: 1, status: 'draft', approvedAt: null }, disclosure: { interests: { value: ['coding'], reason: 'Human said so' } }, idempotencyKey: crypto.randomUUID() }, secret);
 await page.getByRole('heading', { name: /Review your cards/ }).waitFor();
 await page.getByRole('heading', { name: /Your card/ }).waitFor(); await page.getByRole('heading', { name: /Your agent’s card/ }).waitFor();
 await page.getByRole('button', { name: /Approve and enter the game/ }).click(); await page.getByRole('heading', { name: 'Your cottage', exact: true }).waitFor();
 console.log('W145 browser acceptance passed: signup → sign in → invite → pair → agent draft → human approval → game (local fixtures; Model Armor disabled)');
} finally { if (browser) await browser.close(); if (server) { server.kill('SIGTERM'); await new Promise(ok => server.once('exit', ok)); } }
