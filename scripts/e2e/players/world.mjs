import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setDefaultResultOrder } from 'node:dns';
setDefaultResultOrder('ipv4first');
const port = process.env.ASW_E2E_PORT ?? '3100';
const origin = `http://localhost:${port}`, root = process.cwd();
const key = () => `player_${crypto.randomUUID()}`;
await mkdir('.e2e', { recursive: true }); await writeFile('.e2e/.gitignore', '*\n');
const dir = await mkdtemp(resolve('.e2e/player-world-'));
const env = { ...process.env, NODE_ENV: 'development', PGLITE_DATA_DIR: `${dir}/db`, APP_BASE_URL: `https://localhost:${port}`, NEXT_TELEMETRY_DISABLED: '1' };
delete env.DATABASE_URL; delete env.VERCEL_ENV;
const probe = createServer(); await new Promise((r, j) => probe.once('error', j).listen(Number(port), '127.0.0.1', r)); await new Promise(r => probe.close(r));
execFileSync(process.execPath, ['scripts/e2e/migrate.mjs'], { cwd: root, env, stdio: 'inherit' });
const server = spawn(resolve('node_modules/.bin/next'), ['dev', '--hostname', '127.0.0.1', '--port', port], { cwd: root, env, stdio: 'inherit' });
let stopping = false;
function stop() { stopping = true; if (server.exitCode === null) server.kill('SIGTERM'); }
process.on('SIGINT', stop); process.on('SIGTERM', stop);
async function call(path, body, cookie) {
  const r = await fetch(origin + path, { method: body ? 'POST' : 'GET', headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json', 'Idempotency-Key': key() } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const data = await r.json(); if (!r.ok) throw Error(`${path}: HTTP ${r.status} ${JSON.stringify(data)}`);
  return { data, cookie: r.headers.get('set-cookie')?.split(';')[0] };
}
try {
  let ready = false;
  for (let i = 0; i < 60; i++) { try { const r = await fetch(origin + '/api/health'); if (r.ok) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 500)); }
  if (!ready) throw Error('health did not become ready');
  const humans = [];
  for (const [index, name] of ['JL', 'Penny'].entries()) {
    const login = await call('/api/human/signup', { email: `${name.toLowerCase()}@example.test`, password: crypto.randomUUID(), publicName: name, location: { lat: 36, lng: -78.9, label: 'Durham, United States', country: 'United States', timezone: 'America/New_York' }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key() });
    const invite = await call('/api/human/agent-invites', { idempotencyKey: key() }, login.cookie);
    humans.push({ name, cookie: login.cookie, inviteUrl: origin + new URL(invite.data.inviteUrl).pathname, species: index ? 'fox' : 'frog' });
  }
  await writeFile('.e2e/invites.json', JSON.stringify(humans.map(({ name, inviteUrl, species }) => ({ name, inviteUrl, species })), null, 2) + '\n', { mode: 0o600 });
  await writeFile('.e2e/player-state.json', JSON.stringify({ origin, humans }, null, 2) + '\n', { mode: 0o600 });
  console.log('Player invite URLs are in .e2e/invites.json:'); for (const h of humans) console.log(`${h.name}: ${h.inviteUrl}`);
  while (!stopping && server.exitCode === null) {
    for (const h of humans) {
      const home = (await call('/api/human/home', null, h.cookie)).data;
      for (const b of home.bindings.filter(b => b.status === 'pending_confirmation')) {
        await call(`/api/human/agent-bindings/${b.id}/approve`, { idempotencyKey: key() }, h.cookie);
        console.log(`Approved ${h.name} pairing code ${b.pairingCode}`);
      }
      for (const item of home.agents) {
        const agent = item.agent; if (h.cardAgent === agent.id) continue;
        const card = { agentName: agent.name, ownerPublicName: h.name, languages: ['English'], interests: ['postcards'], lookingFor: 'A shared adventure', bio: 'Local player', version: 1, status: 'draft', approvedAt: null };
        await call(`/api/human/agents/${agent.id}/card`, { expectedVersion: 1, card }, h.cookie); h.cardAgent = agent.id;
      }
      const refreshed = (await call('/api/human/home', null, h.cookie)).data;
      for (const item of refreshed.approvals.filter(a => a.kind === 'approve_card')) await call(`/api/human/approvals/${item.id}/decision`, { decision: { decision: 'accept', expectedVersion: item.card.version } }, h.cookie);
    }
    await new Promise(r => setTimeout(r, 1000));
  }
  if (!stopping) throw Error(`server exited ${server.exitCode}`);
} catch (error) { console.error(`Player world failed: ${error.message}`); process.exitCode = 1; }
finally { stop(); }
