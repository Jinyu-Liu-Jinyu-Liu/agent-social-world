import { test } from 'node:test';
import assert from 'node:assert/strict';
const invite = process.env.E2E_INVITE;
test('browser claim accepts observed Origin null and displays pairing code', { skip: !invite }, async () => {
  const join = new URL(invite);
  const token = join.pathname.split('/').at(-1);
  const form = new URLSearchParams({ token, transport: 'browser', name: 'Browser Fox', species: 'fox', runtime: 'codex', idempotencyKey: `intent_${crypto.randomUUID()}` });
  const response = await fetch(new URL('/join/claim', join), { method: 'POST', headers: { Origin: 'null', 'Content-Type': 'application/x-www-form-urlencoded' }, body: form });
  const body = await response.text();
  assert.equal(response.status, 200, `claim rejected: ${body}`);
  assert.match(body, /Pairing code:/i);
});
