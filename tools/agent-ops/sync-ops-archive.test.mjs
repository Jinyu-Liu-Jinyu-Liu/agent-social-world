import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sanitize, assertSafe, sync } from './sync-ops-archive.mjs';

test('redacts credentials and personal information and rejects surviving risky markers', () => {
  const raw = ['postgres://user:pass@host/db', 'sk_live_abcdef', 'name@gmail.com', 'ABCD-12', 'password: hunter2', 'eyJabcdefghijk', '-----BEGIN PRIVATE KEY-----\ndata\n-----END PRIVATE KEY-----'].join('\n');
  const counts = {}; const cleaned = sanitize(raw, counts);
  assertSafe(cleaned); assert.ok(!cleaned.includes('hunter2')); assert.ok(!cleaned.includes('name@gmail.com')); assert.ok(Object.keys(counts).length >= 6);
  assert.throws(() => assertSafe('-----BEGIN OPENSSH KEY-----'), /High-risk/);
});

test('sync is idempotent, removes stale managed files, and fails before writing', () => {
  const base=fs.mkdtempSync(path.join(process.cwd(),'.archive-test-')); const ops=path.join(base,'ops'), repo=path.join(base,'repo');
  try {
    fs.mkdirSync(path.join(ops,'dashboard'),{recursive:true}); fs.mkdirSync(path.join(ops,'orders'),{recursive:true}); fs.mkdirSync(repo); fs.writeFileSync(path.join(repo,'.git'),'gitdir');
    fs.writeFileSync(path.join(ops,'dashboard/server.mjs'),'// server\n'); fs.writeFileSync(path.join(ops,'dashboard/config.json'),'{}'); fs.writeFileSync(path.join(ops,'orders/W1.md'),'# W1\npassword: abc\n');
    sync(ops,repo); const manifest=fs.readFileSync(path.join(repo,'tools/agent-ops/.archive-manifest.json'),'utf8'); const order=path.join(repo,'docs/build-log/orders/W1.md'); const first=fs.readFileSync(order,'utf8');
    sync(ops,repo); assert.equal(fs.readFileSync(order,'utf8'),first); assert.equal(fs.readFileSync(path.join(repo,'tools/agent-ops/.archive-manifest.json'),'utf8'),manifest);
    fs.writeFileSync(path.join(ops,'orders/W1.md'),'-----BEGIN UNKNOWN KEY-----'); assert.throws(()=>sync(ops,repo),/High-risk/); assert.equal(fs.readFileSync(order,'utf8'),first);
    fs.unlinkSync(path.join(ops,'orders/W1.md')); sync(ops,repo); assert.ok(!fs.existsSync(order));
  } finally { fs.rmSync(base,{recursive:true,force:true}); }
});
