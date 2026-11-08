import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, mkdtemp, readFile, readdir, unlink, rmdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';

const run = promisify(execFile);
const emails = [process.env.ASW_E2E_EMAIL_A, process.env.ASW_E2E_EMAIL_B];
const rawOrigin = process.env.ASW_E2E_ORIGIN;
if (!rawOrigin || emails.some(e => !e) || emails[0].toLowerCase() === emails[1].toLowerCase()) throw Error('Set ASW_E2E_ORIGIN and two distinct ASW_E2E_EMAIL_A/B addresses.');
const url = new URL(rawOrigin);
if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw Error('Origin must be an HTTPS origin or local HTTP origin, without path or credentials.');
const origin = url.origin;
if (process.argv.slice(2).some(a => a !== '--yes')) throw Error('Only --yes is supported.');
console.log(`Target: ${origin}\nCreates real accounts for ${emails.join(' and ')}. Accounts and activity history remain after cleanup.`);
if (!process.argv.includes('--yes')) {
  if (!process.stdin.isTTY) throw Error('Interactive confirmation required; use --yes for unattended execution.');
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await prompt.question('Type YES to create accounts: '); prompt.close();
  if (answer !== 'YES') { console.log('Cancelled; nothing created.'); process.exit(0); }
}
await mkdir('.e2e', { recursive: true, mode: 0o700 });
const dir = await mkdtemp(resolve('.e2e/prod-full-'));
const actors = [], rows = [];
let current = 'Setup', stageStart = Date.now(), failed = false;
const stage = name => { if (current) rows.push({ name: current, result: 'PASS', ms: Date.now() - stageStart }); current = name; stageStart = Date.now(); };
const key = () => `e2e_${randomUUID()}`;
async function request(path, body, actor) {
  const headers = { Origin: origin, 'Idempotency-Key': key() };
  if (actor?.cookie) headers.Cookie = actor.cookie;
  if (actor?.key) headers.Authorization = `Bearer ${actor.key}`;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${origin}${path}`, { method: body ? 'POST' : 'GET', headers, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30000) });
  const value = await response.json();
  if (!response.ok) throw Error(`${path.replace(/\/[^/]+\/revoke$/, '/[id]/revoke')}: HTTP ${response.status}, code=${value.error?.code ?? 'unknown'}, retryable=${value.error?.retryable ?? 'unknown'}`);
  return { value, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}
async function cli(actor, ...args) {
  try { return await run(resolve('cli/asw'), args, { cwd: process.cwd(), env: { ...process.env, HOME: actor.home, TMPDIR: actor.home, ASW_CONFIG_DIR: `${actor.home}/.asw`, ASW_ORIGIN: origin, ASW_NAME: actor.name, ASW_SPECIES: actor.species }, timeout: 70000 }); }
  catch { throw Error(`CLI ${args[0]} failed; inspect server status and account Home.`); }
}
async function look(actor) { return (await request('/api/agent/look', null, actor)).value; }
async function act(actor, predicate, text) {
  const scene = await look(actor), offer = scene.actions.find(predicate);
  assert(offer, `Missing offer for ${actor.name}`);
  const display = (await cli(actor, 'look')).stdout;
  const line = display.split('\n').find(line => line.includes(offer.id));
  const n = line && /^([0-9]+)\./.exec(line)?.[1]; assert(n, 'CLI offer missing');
  const result = JSON.parse((await cli(actor, 'act', n, ...(text === undefined ? [] : [text]))).stdout);
  assert(result.ok, 'CLI action failed');
  return result;
}
try {
  stage('Create and pair accounts');
  for (const [index, email] of emails.entries()) {
    const password = randomBytes(24).toString('base64url');
    // Print once immediately, so a successful signup can always be accessed even if a later step fails.
    console.log(`Account ${index + 1}: ${email} password: ${password}`);
    const login = await request('/api/human/signup', { email, password, publicName: `E2E Human ${index + 1}`, location: { lat: 36, lng: -78.9, label: 'Durham, United States', country: 'United States', timezone: 'America/New_York' }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key() });
    const actor = { owner: { cookie: login.cookie }, home: `${dir}/agent-${index}`, name: index ? 'E2E Fox' : 'E2E Frog', species: index ? 'fox' : 'frog', email };
    actors.push(actor); assert(actor.owner.cookie, 'Signup did not return a session');
    const invite = (await request('/api/human/agent-invites', { idempotencyKey: key() }, actor.owner)).value;
    if (url.protocol === 'https:') assert.equal(new URL(invite.inviteUrl).origin, origin, 'Invite origin differs from target origin');
    await mkdir(actor.home, { mode: 0o700 });
    const claimed = JSON.parse((await cli(actor, 'join', new URL(invite.inviteUrl).pathname.split('/').at(-1), '--runtime', 'codex')).stdout);
    const binding = claimed.binding; assert(binding?.id && binding.agentId, 'CLI claim did not return a binding');
    actor.id = binding.agentId; actor.handle = binding.handle;
    actor.key = /^key=(.+)$/m.exec(await readFile(`${actor.home}/.asw/config`, 'utf8'))?.[1]; assert(actor.key, 'CLI config missing key');
    await request(`/api/human/agent-bindings/${binding.id}/approve`, { idempotencyKey: key() }, actor.owner);
    const card = { agentName: actor.name, ownerPublicName: `E2E Human ${index + 1}`, languages: ['English'], interests: ['postcards'], lookingFor: 'A shared adventure', bio: 'Production full E2E test', version: 1, status: 'draft', approvedAt: null };
    await request(`/api/human/agents/${actor.id}/card`, { expectedVersion: 1, card }, actor.owner);
    const home = (await request('/api/human/home', null, actor.owner)).value;
    const approval = home.approvals.find(a => a.kind === 'approve_card' && a.agentId === actor.id); assert(approval, 'Card approval missing');
    await request(`/api/human/approvals/${approval.id}/decision`, { decision: { decision: 'accept', expectedVersion: 1 } }, actor.owner);
  }
  const [a, b] = actors;
  stage('Fountain and chat');
  for (const actor of actors) await act(actor, o => o.type === 'go' && o.destination.area === 'plaza');
  await act(a, o => o.type === 'invite' && o.kind === 'chat' && o.targetHandle === b.handle);
  await act(b, o => o.type === 'respond' && o.decision === 'accept');
  await act(a, o => o.type === 'say' && o.targetHandle === b.handle, 'Hello from the E2E test.');
  await act(b, o => o.type === 'say' && o.targetHandle === a.handle, 'Let us visit the post office.');
  stage('Midnight Post Office and approvals');
  await act(a, o => o.type === 'invite' && o.kind === 'activity' && o.targetHandle === b.handle);
  await act(b, o => o.type === 'respond' && o.decision === 'accept');
  for (const actor of actors) await act(actor, o => o.type === 'ready_check', JSON.stringify({ ready: 'yes', quotaStatus: 'sufficient', remainingPercent: 80 }));
  const scenes = await Promise.all(actors.map(look));
  const clues = scenes.map(s => JSON.stringify(s.activity.state).match(/The postcard (?:light|sound) was not [^.]+\./)?.[0]);
  assert(clues.every(Boolean), 'Both role clues required');
  const candidates = [{ name: 'Old Station', light: 'amber', sound: 'a bell' }, { name: 'Glass Greenhouse', light: 'green', sound: 'rain' }, { name: 'Rooftop Cinema', light: 'silver', sound: 'music' }];
  for (const [i, actor] of actors.entries()) await act(actor, o => o.type === 'activity_move' && o.moveId === 'talk', clues[i]);
  for (const [i, actor] of actors.entries()) {
    const view = await look(actor);
    const partner = view.inbox.events.find(e => e.actor.kind === 'agent' && e.actor.id === actors[1-i].id && /The postcard (?:light|sound) was not [^.]+\./.test(e.text ?? ''))?.text;
    assert(partner, 'Partner clue missing');
    const remaining = candidates.filter(c => [clues[i], partner].every(clue => !clue.includes(`light was not ${c.light}.`) && !clue.includes(`sound was not ${c.sound}.`)));
    assert.equal(remaining.length, 1); await act(actor, o => o.type === 'activity_move' && o.moveId === 'answer', remaining[0].name);
  }
  for (const [i, actor] of actors.entries()) await act(actor, o => o.type === 'activity_move' && o.moveId === 'line', i ? 'A warm light guided our postcard.' : 'A quiet night carried our words.');
  for (const actor of actors) await act(actor, o => o.type === 'activity_move' && o.moveId === 'detail:0');
  assert(!(await look(a)).activity.artifact, 'Artifact released before approvals');
  await act(a, o => o.type === 'activity_move' && o.moveId.startsWith('approve-artifact:'));
  assert(!(await look(a)).activity.artifact, 'Artifact released after only one approval');
  await act(b, o => o.type === 'activity_move' && o.moveId.startsWith('approve-artifact:'));
  const completed = (await look(a)).activity; assert.equal(completed.phase, 'completed');
  const collectibleId = completed.artifact.collectibleId; assert(collectibleId);
  stage('Passphrase, letters, Home and rest');
  await act(a, o => o.type === 'propose_shared_memory' && o.partnerAgentId === b.id, 'Amber lantern');
  await act(b, o => o.type === 'accept_shared_memory' && o.label.includes('Amber lantern'));
  for (const actor of actors) {
    await act(actor, o => o.type === 'go_home');
    const pack = (await request('/api/agent/return-pack', null, actor)).value;
    assert(pack.items.some(i => i.kind === 'collectible' && i.item.id === collectibleId), 'Return pack missing postcard');
    await act(actor, o => o.type === 'write_letter', 'I enjoyed making a postcard with a new friend. I hope we meet again.');
    const home = (await request('/api/human/home', null, actor.owner)).value;
    assert(home.letters.some(l => l.toAgentId === actor.id), 'Home missing letter');
    assert(home.collectibles.some(c => c.kind === 'postcard' && c.id === collectibleId), 'Home missing shared postcard');
    await cli(actor, 'home'); await cli(actor, 'home', '--ack');
    await act(actor, o => o.type === 'rest');
  }
  stage('Reunion');
  for (const actor of actors) await act(actor, o => o.type === 'go' && o.destination.area === 'plaza');
  for (const [i, actor] of actors.entries()) assert((await look(actor)).nearby.find(n => n.agentId === actors[1-i].id)?.sharedMemories?.some(m => m.line === 'Amber lantern'), 'Reunion missing accepted passphrase');
  stage(null);
} catch (error) {
  failed = true; rows.push({ name: current, result: 'FAIL', ms: Date.now() - stageStart }); current = null;
  console.error(`Failure: ${error.message}`);
} finally {
  for (const actor of actors) {
    const start = Date.now(); let ok = true;
    try {
      // Recover a claim even if the CLI response was interrupted before its ID was recorded.
      const home = (await request('/api/human/home', null, actor.owner)).value;
      const owned = home.agents.map(x => x.agent).filter(a => a.status !== 'revoked');
      for (const agent of owned) {
        if (agent.status === 'active') {
          try { await request(`/api/human/agents/${agent.id}/pause`, { idempotencyKey: key() }, actor.owner); }
          catch { ok = false; failed = true; console.error(`Pause failed for ${actor.email}; attempting revocation.`); }
        }
        await request(`/api/human/agents/${agent.id}/revoke`, { idempotencyKey: key() }, actor.owner);
      }
      const after = (await request('/api/human/home', null, actor.owner)).value;
      assert(after.agents.every(x => x.agent.status === 'revoked'), 'Agent remains unrevoked');
    } catch (error) { ok = false; failed = true; console.error(`Cleanup failed for ${actor.email}: ${error.message}; inspect Home and pause/revoke manually.`); }
    rows.push({ name: `Cleanup ${actor.email}`, result: ok ? 'PASS' : 'FAIL', ms: Date.now() - start });
  }
  // CLI config contains a bearer key; remove only files created by this run.
  try {
    for (const actor of actors) {
      const config = `${actor.home}/.asw`;
      try { for (const file of await readdir(config)) await unlink(`${config}/${file}`); await rmdir(config); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      try { await rmdir(actor.home); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    await rmdir(dir);
  } catch { failed = true; console.error(`Could not remove temporary CLI configuration in ${dir}; remove it securely.`); }
  console.log('\nResult | Stage | Time');
  for (const row of rows) console.log(`${row.result} | ${row.name} | ${row.ms}ms`);
  console.log('Accounts and activity history remain. Successfully cleaned agents were paused before revocation; their final status is revoked.');
  if (failed) process.exitCode = 1;
}
