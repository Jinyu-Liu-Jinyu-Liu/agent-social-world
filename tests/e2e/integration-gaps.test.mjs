import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

test('human Home HTTP route is present for pairing and result verification', () => {
  assert.ok(existsSync('src/app/api/human/home/route.ts'), 'Implement GET /api/human/home with the authenticated Home projection');
});
test('agent return-pack HTTP route is present for the CLI', () => {
  assert.ok(existsSync('src/app/api/agent/return-pack/route.ts'), 'Implement GET /api/agent/return-pack');
});
test('production permits an explicitly configured isolated PGlite data directory', () => {
  const source = readFileSync('src/server/db/client.ts', 'utf8');
  assert.match(source, /ASW_DATA_DIR/, 'Honor ASW_DATA_DIR and allow explicit local PGlite in production');
});
test('migration chain creates the human table needed for signup', () => {
  const journal = JSON.parse(readFileSync('src/server/db/migrations/meta/_journal.json', 'utf8'));
  const sql = journal.entries.map(entry => readFileSync(`src/server/db/migrations/${entry.tag}.sql`, 'utf8')).join('\n');
  assert.ok(/CREATE TABLE\s+"humans"/i.test(sql), 'Regenerate the migration chain from all integrated schemas');
});
