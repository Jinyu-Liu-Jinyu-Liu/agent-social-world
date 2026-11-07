import { spawn, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'node:net';
import assert from 'node:assert/strict';

// A disposable tracked-source snapshot keeps the fixed .data path away from user data.
const root = process.cwd();
const base = resolve(root, '.e2e');
await mkdir(base, { recursive: true });
await writeFile(resolve(base, '.gitignore'), '*\n');
const world = await mkdtemp(resolve(base, 'world-'));
const archive = spawnSync('git', ['archive', 'HEAD'], { cwd: root, maxBuffer: 100 * 1024 * 1024 });
if (archive.status !== 0) throw new Error('git archive failed');
const extract = spawnSync('tar', ['-x', '-C', world], { input: archive.stdout });
if (extract.status !== 0) throw new Error('extracting isolated source failed');
await symlink(resolve(root, 'node_modules'), resolve(world, 'node_modules'), 'dir');
const started = Date.now();
const transcript = [`# E2E local run`, ``, `Snapshot: ${world}`, `Started: ${new Date().toISOString()}`, ``];
function note(message) { console.log(message); transcript.push(message); }
let server;
try {
  note('Building isolated source snapshot');
  const build = spawnSync('pnpm', ['build'], { cwd: world, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (build.status !== 0) throw new Error(`build failed:\n${(build.stderr + build.stdout).slice(-4000)}`);
  const probe = createServer();
  await new Promise((resolve, reject) => probe.once('error', reject).listen(3100, '127.0.0.1', resolve));
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  note('Starting production server on 127.0.0.1:3100');
  const env = { ...process.env, NODE_ENV: 'production', APP_BASE_URL: 'https://localhost:3100' };
  delete env.DATABASE_URL; delete env.DATABASE_URL_UNPOOLED; delete env.VERCEL_ENV;
  server = spawn(process.execPath, [resolve(root, 'node_modules/next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', '3100'], { cwd: world, env, stdio: 'ignore' });
  let response;
  for (let i = 0; i < 40; i++) {
    if (server.exitCode !== null) throw new Error(`server exited with ${server.exitCode}`);
    try { response = await fetch('http://127.0.0.1:3100/api/health', { signal: AbortSignal.timeout(1000) }); break; } catch { await new Promise(r => setTimeout(r, 500)); }
  }
  assert.ok(response, 'server did not respond');
  const health = await response.json();
  assert.equal(response.status, 200, `health returned ${response.status}: ${JSON.stringify(health)}`);
  assert.equal(health.db, 'pglite', `expected a fresh PGlite database: ${JSON.stringify(health)}`);
  throw new Error('Full-day bot scenario is not implemented; do not treat health as E2E success');
} catch (error) { note(`FAIL: ${error.message}`); process.exitCode = 1; }
finally {
  if (server && server.exitCode === null) server.kill('SIGTERM');
  note(`Elapsed: ${Date.now() - started}ms`);
  await writeFile(resolve(base, 'last-run.md'), `${transcript.join('\n')}\n`);
  await rm(world, { recursive: true, force: true });
}
