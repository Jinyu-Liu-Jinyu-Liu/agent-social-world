import { test } from 'node:test';
import assert from 'node:assert/strict';
const origin = process.env.E2E_ORIGIN;
const key = process.env.E2E_AGENT_KEY;
test('agent bearer credential receives 403 on human binding approval', { skip: !origin || !key }, async () => {
  const response = await fetch(`${origin}/api/human/agent-bindings/bnd_fake/approve`, { method: 'POST', headers: { Origin: origin, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ idempotencyKey: `intent_${crypto.randomUUID()}` }) });
  assert.equal(response.status, 403);
});
test('127.0.0.1 same-origin signup is not rejected as cross-origin', { skip: !origin }, async () => {
  const url = new URL(origin); url.hostname = '127.0.0.1';
  const response = await fetch(new URL('/api/human/signup', url), { method: 'POST', headers: { Origin: url.origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `probe-${crypto.randomUUID()}@example.test`, password: crypto.randomUUID(), publicName: 'Probe', location: { lat: 36, lng: -78.9, label: 'Durham, United States', country: 'United States', timezone: 'America/New_York' }, adultAttested: true, plazaRangeKm: 5, idempotencyKey: `intent_${crypto.randomUUID()}` }) });
  assert.notEqual(response.status, 403);
});
