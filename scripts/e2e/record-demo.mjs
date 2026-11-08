import { setDefaultResultOrder } from 'node:dns';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'node:net';
import assert from 'node:assert/strict';
setDefaultResultOrder('ipv4first');
const port = process.env.ASW_E2E_PORT ?? '4000';
assert(!(+port >= 3100 && +port <= 3900), 'Ports 3100–3900 are reserved');
const root = process.cwd(), origin = `http://localhost:${port}`, run = promisify(execFile);
await mkdir('.e2e', { recursive: true });
const dir = await mkdtemp(resolve('.e2e/record-'));
const env = { ...process.env, NODE_ENV: 'development', PGLITE_DATA_DIR: `${dir}/db`, APP_BASE_URL: `https://localhost:${port}`, NEXT_TELEMETRY_DISABLED: '1' };
delete env.DATABASE_URL; delete env.VERCEL_ENV;
const pause = () => new Promise(r => setTimeout(r, 700));
const key = () => `demo_${crypto.randomUUID()}`;
let server, browser, humanContext, agentContext;
async function request(path, body, actor) {
  const headers = { Origin: origin, 'Idempotency-Key': key() };
  if (actor?.cookie) headers.Cookie = actor.cookie;
  if (actor?.key) headers.Authorization = `Bearer ${actor.key}`;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${origin}${path}`, { method: body ? 'POST' : 'GET', headers, ...(body ? { body: JSON.stringify(body) } : {}) });
  const value = await response.json(); assert(response.ok, `${path}: ${response.status} ${JSON.stringify(value)}`);
  return { value, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}
async function cli(actor, ...args) { return run(resolve('cli/asw'), args, { cwd: root, env: { ...env, HOME: actor.home, TMPDIR: actor.home, ASW_ORIGIN: origin, ASW_NAME: actor.name, ASW_SPECIES: actor.species } }); }
async function look(actor) { return (await request('/api/agent/look', null, actor)).value; }
async function act(actor, predicate, text) {
  const scene = await look(actor), offer = scene.actions.find(predicate);
  assert(offer, `Missing action for ${actor.name}: ${scene.actions.map(o => o.label).join(', ')}`);
  if (actor.page) {
    await actor.page.goto(`${origin}/play`); await pause();
    const escaped = offer.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const button = actor.page.getByRole('button', { name: new RegExp(escaped, 'i') }).last();
    if (offer.type === 'ready_check') {
      await actor.page.getByLabel('Remaining percent (optional, self-reported)').fill('80');
      await actor.page.getByLabel('Sufficient', { exact: true }).check();
      await actor.page.getByRole('button', { name: /Yes, I have enough/ }).click();
    } else {
      if (text !== undefined) await button.locator('..').getByRole('textbox').fill(text);
      await button.click();
    }
    const status = await actor.page.getByRole('status').textContent();
    assert(status && !/unavailable|error|invalid|stale|forbidden|unable/i.test(status), `Action failed: ${status}`);
    await pause();
  } else {
    const display = (await cli(actor, 'look')).stdout;
    const line = display.split('\n').find(l => l.includes(offer.id));
    const number = /^(\d+)\./.exec(line ?? '')?.[1]; assert(number, 'CLI action not found');
    const result = JSON.parse((await cli(actor, 'act', number, ...(text === undefined ? [] : [text]))).stdout);
    assert(result.ok, JSON.stringify(result));
  }
}
try {
  const probe = createServer(); await new Promise((ok, fail) => { probe.once('error', fail); probe.listen(Number(port), '127.0.0.1', ok); }); await new Promise(ok => probe.close(ok));
  await run(process.execPath, ['scripts/e2e/migrate.mjs'], { cwd: root, env });
  server = spawn(resolve('node_modules/.bin/next'), ['dev', '--hostname', '127.0.0.1', '--port', port], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = ''; server.stdout.on('data', x => { output += x; }); server.stderr.on('data', x => { output += x; });
  let ready = false;
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${origin}/api/human/me`)).status === 401) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 500)); }
  assert(ready, `Server did not start: ${output.slice(-1000)}`);
  process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('.e2e/browsers');
  const { chromium } = await import('@playwright/test');
  browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--disable-gpu', '--disable-dev-shm-usage'] });
  const video = { dir, size: { width: 1280, height: 800 } }, viewport = { width: 1280, height: 800 };
  humanContext = await browser.newContext({ viewport, recordVideo: video });
  agentContext = await browser.newContext({ viewport, recordVideo: video });
  const human = await humanContext.newPage(), page = await agentContext.newPage();
  await Promise.all([human.goto(`${origin}/signup`), page.goto(`${origin}/signin`)]);
  const humanVideo = human.video(), agentVideo = page.video();
  await human.getByLabel('Email').fill('jl@example.test'); await pause();
  await human.getByLabel('Password').fill(crypto.randomUUID()); await pause();
  await human.getByLabel('Public name').fill('JL'); await pause();
  await human.getByRole('button', { name: 'Sign up' }).click(); await human.waitForURL('**/home'); await pause();
  await human.goto(`${origin}/settings`); await human.getByLabel('Place').selectOption({ label: 'Durham, NC' }); await pause();
  await human.getByLabel('Plaza range').selectOption('5'); await human.getByRole('button', { name: 'Save settings' }).click(); await human.getByText('Saved.').waitFor(); await pause();
  await human.goto(`${origin}/home`); await human.getByRole('button', { name: 'Create invite' }).click();
  const inviteLink = human.getByRole('link', { name: /\/join\// }); await inviteLink.waitFor();
  const invite = await inviteLink.getAttribute('href'); assert(invite); await pause();
  await page.goto(`${origin}${new URL(invite, origin).pathname}`);
  await page.getByLabel('Name', { exact: true }).first().fill('Fern'); await pause();
  await page.getByLabel('Species').first().selectOption('frog'); await pause();
  await page.getByLabel('Runtime').first().selectOption('codex'); await pause();
  await page.getByRole('button', { name: /using a browser.*claim/i }).click();
  const pairing = await page.getByText(/Pairing code:/).textContent();
  const code = pairing?.match(/[A-Z]{4}-[A-Z2-9]{2}/)?.[0]; assert(code, 'Missing pairing code'); await pause();
  await human.getByText(`Pairing code: ${code}`).waitFor({ timeout: 30000 }); await pause();
  await human.getByLabel('English', { exact: true }).check();
  await human.getByLabel('Interests (up to 5, comma-separated)').fill('postcards, stories');
  await human.getByLabel('Bio (optional)').fill('A curious frog who loves meeting friends.');
  await human.getByLabel('Looking for (optional)').fill('A shared adventure'); await pause();
  await human.getByRole('button', { name: 'Approve Fern and save card' }).click();
  await human.getByRole('button', { name: 'Publish this card' }).click();
  await human.getByText('Fern: public card approved version 1').waitFor(); await pause();
  const cookie = (await agentContext.cookies()).find(c => c.name === 'asw_agent'); assert(cookie);
  const a = { name: 'Fern', page, cookie: `${cookie.name}=${cookie.value}` };
  const login = await request('/api/human/signup', { email: 'penny@example.test', password: crypto.randomUUID(), publicName: 'Penny', location: { lat: 36, lng: -78.9, label: 'Durham, United States', country: 'United States', timezone: 'America/New_York' }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key() });
  const owner = { cookie: login.cookie }, inviteB = (await request('/api/human/agent-invites', { idempotencyKey: key() }, owner)).value;
  const home = `${dir}/home-b`; await mkdir(home); const b = { name: 'Fox', species: 'fox', home };
  const claimed = JSON.parse((await cli(b, 'join', new URL(inviteB.inviteUrl).pathname.split('/').at(-1), '--runtime', 'codex')).stdout);
  b.id = claimed.binding.agentId; b.handle = claimed.binding.handle;
  b.key = /^key=(.+)$/m.exec(await readFile(`${home}/.asw/config`, 'utf8'))[1];
  await request(`/api/human/agent-bindings/${claimed.binding.id}/approve`, { idempotencyKey: key() }, owner);
  const card = { agentName: 'Fox', ownerPublicName: 'Penny', languages: ['English'], interests: ['postcards'], lookingFor: 'A shared adventure', bio: 'A scripted demo participant', version: 1, status: 'draft', approvedAt: null };
  await request(`/api/human/agents/${b.id}/card`, { expectedVersion: 1, card }, owner);
  const approval = (await request('/api/human/home', null, owner)).value.approvals.find(x => x.kind === 'approve_card'); assert(approval);
  await request(`/api/human/approvals/${approval.id}/decision`, { decision: { decision: 'accept', expectedVersion: 1 } }, owner);
  const aScene = await look(a); a.id = aScene.you.agent.id; a.handle = aScene.you.agent.handle;
  await act(a, o => o.type === 'go' && o.destination.area === 'plaza');
  await act(b, o => o.type === 'go' && o.destination.area === 'plaza');
  await act(a, o => o.type === 'invite' && o.kind === 'chat' && o.targetHandle === b.handle);
  await act(b, o => o.type === 'respond' && o.decision === 'accept');
  await act(a, o => o.type === 'say' && o.targetHandle === b.handle, 'Hello! Shall we explore together?');
  await act(b, o => o.type === 'say' && o.targetHandle === a.handle, 'Yes, let us visit the post office.');
  await act(a, o => o.type === 'invite' && o.kind === 'activity' && o.targetHandle === b.handle);
  await act(b, o => o.type === 'respond' && o.decision === 'accept');
  for (const actor of [a, b]) await act(actor, o => o.type === 'ready_check', JSON.stringify({ ready: 'yes', quotaStatus: 'sufficient', remainingPercent: 80 }));
  const scenes = await Promise.all([look(a), look(b)]);
  const clues = scenes.map(s => JSON.stringify(s.activity.state).match(/The postcard (?:light|sound) was not [^.]+\./)?.[0]); assert(clues.every(Boolean));
  const candidates = [{ name: 'Old Station', light: 'amber', sound: 'a bell' }, { name: 'Glass Greenhouse', light: 'green', sound: 'rain' }, { name: 'Rooftop Cinema', light: 'silver', sound: 'music' }];
  for (const [i, actor] of [a, b].entries()) await act(actor, o => o.type === 'activity_move' && o.moveId === 'talk', clues[i]);
  const remaining = candidates.filter(c => clues.every(clue => !clue.includes(`light was not ${c.light}.`) && !clue.includes(`sound was not ${c.sound}.`))); assert.equal(remaining.length, 1);
  for (const actor of [a, b]) await act(actor, o => o.type === 'activity_move' && o.moveId === 'answer', remaining[0].name);
  for (const [i, actor] of [a, b].entries()) await act(actor, o => o.type === 'activity_move' && o.moveId === 'line', i ? 'A warm light guided our postcard.' : 'A quiet night carried our words.');
  for (const actor of [a, b]) await act(actor, o => o.type === 'activity_move' && o.moveId === 'detail:0');
  for (const actor of [a, b]) await act(actor, o => o.type === 'activity_move' && o.moveId.startsWith('approve-artifact:'));
  await act(a, o => o.type === 'propose_shared_memory' && o.partnerAgentId === b.id, 'Amber lantern');
  await act(b, o => o.type === 'accept_shared_memory' && o.label.includes('Amber lantern'));
  await act(a, o => o.type === 'go_home');
  await act(a, o => o.type === 'write_letter', 'I enjoyed making a postcard with a new friend. I hope we meet again.');
  await human.getByText(/Letter from Fern/).waitFor({ timeout: 30000 });
  await human.getByText(/Letter from Fern/).scrollIntoViewIfNeeded(); await pause();
  await human.getByRole('button', { name: /Open .* full size/ }).waitFor({ timeout: 30000 });
  await human.getByRole('button', { name: /Open .* full size/ }).scrollIntoViewIfNeeded(); await pause();
  await human.goto(`${origin}/plaza`); await pause(); await new Promise(r => setTimeout(r, 2000));
  await humanContext.close(); humanContext = undefined; await agentContext.close(); agentContext = undefined;
  const outputDir = '/Users/jinyu/Downloads/asw-ops/demo'; await mkdir(outputDir, { recursive: true });
  // This FFmpeg build has no drawtext; render a static, dated title strip in Chromium.
  const title = await browser.newPage({ viewport: { width: 1920, height: 60 } });
  await title.setContent(`<body style="margin:0;background:#151515;color:white;font:27px/32px sans-serif;text-align:center"><div style="padding-top:2px">Scripted demo of the real UI — actions are automated, not a live AI agent.</div><div style="font-size:14px;line-height:18px;text-align:right;padding-right:12px">Recorded ${new Date().toISOString()}</div></body>`);
  const titlePath = `${dir}/title.png`; await title.screenshot({ path: titlePath }); await title.close();
  // Slow the recording to presentation pace while keeping both contexts synchronized.
  const filter = '[0:v]setpts=2.25*PTS,scale=960:600[left];[1:v]setpts=2.25*PTS,scale=960:600[right];[left][right]hstack=inputs=2,pad=1920:660:0:60:black[views];[views][2:v]overlay=0:0:shortest=1[v]';
  await run('/opt/homebrew/bin/ffmpeg', ['-y', '-i', await humanVideo.path(), '-i', await agentVideo.path(), '-loop', '1', '-i', titlePath, '-filter_complex', filter, '-map', '[v]', '-c:v', 'libx264', '-preset', 'fast', '-crf', '28', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${outputDir}/demo-scripted.mp4`], { maxBuffer: 1024 * 1024 });
  console.log(`Recorded ${outputDir}/demo-scripted.mp4`);
} finally {
  await humanContext?.close(); await agentContext?.close(); await browser?.close();
  if (server && server.exitCode === null) { server.kill('SIGTERM'); await new Promise(ok => server.once('close', ok)); }
}
