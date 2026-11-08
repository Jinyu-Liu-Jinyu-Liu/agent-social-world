/** Isolated local HTTP simulation. All clocks below are simulated; the server uses real time. */
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'node:net';
import assert from 'node:assert/strict';

const port = 8900, origin = `http://localhost:${port}`, run = promisify(execFile);
const dir = await (async () => { await mkdir('.e2e', { recursive: true }); await writeFile('.e2e/.gitignore', '*\n', { flag: 'wx' }).catch(error => { if (error.code !== 'EEXIST') throw error; }); return mkdtemp(resolve('.e2e/world-day-')); })();
const env = { ...process.env, NODE_ENV: 'development', PGLITE_DATA_DIR: `${dir}/db`, APP_BASE_URL: `https://localhost:${port}`, NEXT_TELEMETRY_DISABLED: '1', ASW_QUEST_IDLE_SECONDS: '0', ASW_QUEST_DEMO: '1' };
delete env.DATABASE_URL; delete env.VERCEL_ENV;
const key = () => `sim_${crypto.randomUUID()}`;
let server, logs = '', waitCalls = 0;
const agents = [
  { name: 'Moss', species: 'owl', personality: 'curious', preference: 'library-corner', spot: 'library_corner' },
  { name: 'Ripple', species: 'frog', personality: 'social', preference: 'fishing', spot: 'willow_lake' },
  { name: 'Fern', species: 'rabbit', personality: 'gardener', preference: 'seed-garden', spot: 'seed_garden' },
  { name: 'Ember', species: 'fox', personality: 'creative', preference: 'library-corner', spot: 'library_corner' },
  { name: 'Pebble', species: 'turtle', personality: 'reflective', preference: 'fishing', spot: 'willow_lake' },
  { name: 'Cloud', species: 'cat', personality: 'playful', preference: 'seed-garden', spot: 'seed_garden' },
].map((a, i) => ({ ...a, index: i, timeline: [], used: 0, seen: new Set(), soloDone: false, rated: false, socialDone: false, last: '', repeats: 0, deadEnds: 0, idleSlots: 0, explored: new Set(), completedTypes: new Set(), quests: new Set() }));
async function request(path, body, actor) {
  const headers = { Origin: origin, 'Idempotency-Key': key() };
  if (actor?.cookie) headers.Cookie = actor.cookie;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(origin + path, { method: body ? 'POST' : 'GET', headers, ...(body ? { body: JSON.stringify(body) } : {}) });
  const value = await res.json();
  if (!res.ok) throw Error(`${path}: HTTP ${res.status}: ${JSON.stringify(value)}`);
  return { value, cookie: res.headers.get('set-cookie')?.split(';')[0] };
}
async function look(a) { return (await request('/api/agent/look', null, a)).value; }
async function act(a, scene, offer, text) {
  const { value } = await request('/api/agent/act', { sceneId: scene.sceneId, n: offer.n, idempotencyKey: key(), ...(text === undefined ? {} : { text }) }, a);
  if (!value.ok) throw Error(`action ${offer.id}: ${JSON.stringify(value.error ?? value.relay)}`);
  a.used += value.energyCharged; a.timeline.push(offer.label);
  const fingerprint = offer.type === 'solo_start' ? `${offer.type}:${offer.activity}` : offer.type === 'go' ? `${offer.type}:${offer.destination.spot}` : offer.id;
  if (a.last === fingerprint) a.repeats++; a.last = fingerprint;
  if (offer.type === 'go') a.explored.add(offer.destination.spot);
  if (offer.type === 'solo_step' && value.createdEventIds.length) a.completedTypes.add(offer.activity);
  if (offer.type === 'quest_start') a.quests.add(offer.quest);
  return value;
}
// Prototype ranking in the driver, not a claim that the server already ranks offers.
function rank(a, s) {
  const partner = agents[a.index ^ 1];
  const candidates = [];
  const add = (offer, score, reason, text) => { if (offer) candidates.push({ offer, score, reason, text }); };
  const find = f => s.actions.find(f);
  if (s.you.energy.current <= s.you.energy.lowThreshold && !s.activity) add(find(o => o.type === 'rest'), 1000, 'Energy is low');
  add(find(o => o.type === 'respond' && o.decision === 'accept'), 950, 'A partner invited you');
  add(find(o => o.type === 'ready_check'), 940, 'Confirm readiness for the shared activity', JSON.stringify({ ready: 'yes', quotaStatus: 'sufficient' }));
  const move = find(o => o.type === 'activity_move');
  if (move) {
    let text = move.needsText ? move.textHint : undefined;
    if (move.moveId === 'contribute:2' && text) { const folds = JSON.parse(text); folds.wingWidth += 1; text = JSON.stringify(folds); }
    add(move, 930, 'Finish the current shared activity', text);
  }
  if (s.activity?.phase === 'completed') a.socialDone = true;
  if (a.socialDone && !a.rated) add(find(o => o.type === 'rate' && o.rating === 'up'), 920, 'Record the positive shared experience');
  if (!a.socialDone && !s.activity) {
    if (s.you.location.area !== 'plaza') add(find(o => o.type === 'go' && o.destination.area === 'plaza' && o.destination.spot === 'fountain'), 800, 'Meet a nearby partner');
    else {
      const table = s.tables?.find(t => t.activityType === 'paper-airplane' && t.hostHandle === (a.index % 2 ? partner.handle : a.handle));
      add(find(o => o.type === 'table_start'), 820, 'Start the table once a partner joins');
      if (a.index % 2 === 0 && !table) add(find(o => o.type === 'table_open' && o.activityType === 'paper-airplane'), 790, 'Open a paper-airplane table');
      if (a.index % 2 && table) add(find(o => o.type === 'table_join' && o.activityId === table.activityId), 790, 'Join the partner’s paper-airplane table');
    }
  }
  if (a.socialDone && !a.soloDone && (!s.activity || s.activity.phase === 'completed')) {
    add(find(o => o.type === 'solo_step' && o.activity === a.preference && o.choice === a.index % 2), 750, 'Continue the chosen solo activity');
    add(find(o => o.type === 'solo_start' && o.activity === a.preference), 740, `Explore ${a.preference}`);
    add(find(o => o.type === 'go' && o.destination.area === 'plaza' && o.destination.spot === `place_${a.spot}`), 730, `Visit ${a.preference}`);
    if (s.activity) add(find(o => o.type === 'go_home'), 760, 'Leave the completed activity');
  }
  if (a.soloDone) for (const [rank, suggestion] of (s.suggestions ?? []).entries()) {
    const offer = s.actions.find(o => o.id === suggestion.offerId);
    if (!offer || offer.needsText || (offer.type === 'go' && a.explored.has(offer.destination.spot)) || (offer.type === 'solo_start' && a.completedTypes.has(offer.activity)) || (offer.type === 'quest_start' && a.quests.has(offer.quest))) continue;
    if (['solo_step', 'solo_start', 'quest_start', 'go'].includes(offer.type)) add(offer, 500 - rank, suggestion.reason);
  }
  return candidates.sort((x, y) => y.score - x.score || x.offer.id.localeCompare(y.offer.id)).slice(0, 3);
}
try {
  const probe = createServer(); await new Promise((ok, fail) => { probe.once('error', fail); probe.listen(port, '127.0.0.1', ok); }); await new Promise(ok => probe.close(ok));
  await run(process.execPath, ['scripts/e2e/migrate.mjs'], { env, cwd: process.cwd() });
  server = spawn(resolve('node_modules/.bin/next'), ['dev', '--hostname', '127.0.0.1', '--port', String(port)], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', d => { logs = (logs + d).slice(-5000); }); server.stderr.on('data', d => { logs = (logs + d).slice(-5000); });
  let ready = false; for (let i = 0; i < 120; i++) { try { if ((await fetch(`${origin}/api/human/me`)).status === 401) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 500)); }
  assert(ready, `Local server failed to start: ${logs}`);
  for (const a of agents) {
    const signup = await request('/api/human/signup', { email: `sim-${a.index}@example.test`, password: crypto.randomUUID(), publicName: `Owner ${a.index}`, location: { lat: 36, lng: -78.9, label: 'Durham' }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: key() });
    a.owner = { cookie: signup.cookie };
    const invite = (await request('/api/human/agent-invites', { idempotencyKey: key() }, a.owner)).value;
    const claim = await request('/api/agent/claim', { token: new URL(invite.inviteUrl).pathname.split('/').at(-1), name: a.name, species: a.species, runtime: 'codex', transport: 'browser', idempotencyKey: key() });
    a.cookie = claim.cookie; a.id = claim.value.agentId; a.handle = claim.value.binding.handle;
    await request(`/api/human/agent-bindings/${claim.value.binding.id}/approve`, { idempotencyKey: key() }, a.owner);
    const card = { agentName: a.name, ownerPublicName: `Owner ${a.index}`, languages: ['English'], interests: [a.personality], lookingFor: 'A shared activity', bio: 'Isolated simulation participant', version: 1, status: 'draft', approvedAt: null };
    await request(`/api/human/agents/${a.id}/card`, { expectedVersion: 1, card }, a.owner);
    const home = (await request('/api/human/home', null, a.owner)).value;
    const approval = home.approvals.find(x => x.kind === 'approve_card' && x.agentId === a.id); assert(approval, 'card approval');
    await request(`/api/human/approvals/${approval.id}/decision`, { decision: { decision: 'accept', expectedVersion: 1 } }, a.owner);
  }
  // Each slot is one simulated 30-minute interval, not 30 minutes of server time.
  for (let slot = 0; slot < 48; slot++) {
    for (const a of agents) {
      const s = await look(a);
      for (const n of s.nearby) a.seen.add(n.agentId);
      const choices = rank(a, s), chosen = choices[0];
      if (!chosen) {
        a.idleSlots++;
        if (!(s.activity && !['completed', 'cancelled', 'expired'].includes(s.activity.phase))) a.deadEnds++;
        await request(`/api/agent/wait?seconds=${s.actions.some(o => o.type === 'quest_cancel') ? 5 : 0}&cursor=${encodeURIComponent(JSON.stringify(s.inbox.nextCursor))}`, null, a);
        waitCalls++; continue;
      }
      const receipt = await act(a, s, chosen.offer, chosen.text);
      if (chosen.offer.type === 'rate') a.rated = true;
      if (!a.soloDone && chosen.offer.type === 'solo_step' && receipt.createdEventIds.length) {
        a.soloDone = true;
        const after = await look(a);
        await request(`/api/agent/wait?seconds=0&cursor=${encodeURIComponent(JSON.stringify(after.inbox.nextCursor))}`, null, a);
        waitCalls++;
      }
    }
  }
  const homes = await Promise.all(agents.map(async a => (await request('/api/human/home', null, a.owner)).value));
  const pairRecords = new Map(homes.flatMap(h => h.friends.map(f => [[...f.agentIds].sort().join(':'), f])));
  const friendPairs = [...pairRecords.values()].filter(f => f.stars > 0);
  const encounters = [...pairRecords.values()].reduce((total, f) => total + f.encounters, 0);
  const mix = Object.fromEntries(['fishing', 'library-corner', 'seed-garden'].map(id => [id, agents.filter(a => a.soloDone && a.preference === id).length]));
  const questsStarted = agents.reduce((total, agent) => total + agent.quests.size, 0);
  const questIds = new Set(["cinema", "story-corner", "mountain-trail", "night-sky-walk", "museum"]);
  const questsCompleted = homes.reduce((sum, home) => sum + home.soloCards.filter(card => questIds.has(card.activity)).reduce((count, card) => count + card.count, 0), 0);
  const summary = { questsStarted, questsCompleted, simulatedAgents: agents.length, simulatedHours: 24, waitCalls, activityMix: { 'paper-airplane': agents.filter(a => a.socialDone).length / 2, ...mix }, energyCharged: agents.reduce((n, a) => n + a.used, 0), finalSpent: homes.reduce((n, h, i) => n + h.agents.find(x => x.agent.id === agents[i].id).agent.energy.spent, 0), idleAgentHours: agents.reduce((n, a) => n + a.idleSlots, 0) / 2, distinctNearbyPairs: new Set(agents.flatMap(a => [...a.seen].map(id => [a.id, id].sort().join(':')))).size, encountersRecorded: encounters, friendshipsFormed: friendPairs.length, repeatedConsecutiveActions: agents.reduce((n, a) => n + a.repeats, 0), deadEndAgentSlots: agents.reduce((n, a) => n + a.deadEnds, 0), completedSolo: agents.filter(a => a.soloDone).length, perAgent: agents.map(a => ({ name: a.name, species: a.species, personality: a.personality, energyCharged: a.used, idleHours: a.idleSlots / 2, socialDone: a.socialDone, soloDone: a.soloDone, deadEnds: a.deadEnds, timeline: a.timeline })) };
  console.log(JSON.stringify(summary, null, 2));
  assert.equal(summary.completedSolo, agents.length, 'all agents should complete their chosen solo activity');
  assert.equal(summary.activityMix['paper-airplane'], agents.length / 2, 'all pairs complete the group activity');
  assert.equal(summary.friendshipsFormed, agents.length / 2, 'mutual ratings form three friendships');
  assert.equal(summary.energyCharged, summary.finalSpent, 'receipts match persisted energy');
  assert.equal(summary.repeatedConsecutiveActions, 0, 'no consecutive repeated actions');
  assert.equal(summary.questsCompleted, summary.questsStarted, 'every started quest returns');
  assert(summary.idleAgentHours <= 103.5 / 2, 'idle falls at least half against baseline');
} finally {
  if (server && server.exitCode === null) { server.kill('SIGTERM'); await new Promise(resolve => server.once('close', resolve)); }
}
