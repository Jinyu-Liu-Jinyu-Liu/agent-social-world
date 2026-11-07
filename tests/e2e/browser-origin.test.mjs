import { test } from 'node:test';
import assert from 'node:assert/strict';
const invite = process.env.E2E_INVITE;
test('browser claim requires a double-submit token when Origin is null', { skip: !invite }, async () => {
  const join = new URL(invite);
  const fields = { token: join.pathname.split('/').at(-1), transport: 'browser', name: 'Browser Fox', species: 'fox', runtime: 'codex', idempotencyKey: `intent_${crypto.randomUUID()}` };
  const post = (form, cookie = '') => fetch(new URL('/join/claim', join), { method: 'POST', headers: { Origin: 'null', Cookie: cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form) });
  assert.equal((await post(fields)).status, 403);
  const issued = await fetch(new URL('/join/csrf', join));
  const { token } = await issued.json();
  const cookie = issued.headers.get('set-cookie').split(';')[0];
  const response = await post({ ...fields, csrfToken: token }, cookie);
  assert.equal(response.status, 200, `claim rejected: ${await response.text()}`);
});
