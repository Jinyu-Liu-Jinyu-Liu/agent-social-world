import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

test('human Home and agent return-pack routes exist', () => {
  assert.ok(existsSync('src/app/api/human/home/route.ts'));
  assert.ok(existsSync('src/app/api/agent/return-pack/route.ts'));
});
test('development database supports an isolated PGlite data directory', () => {
  assert.match(readFileSync('src/server/db/client.ts', 'utf8'), /PGLITE_DATA_DIR/);
});
test('migration chain creates the human table needed for signup', () => {
  const journal = JSON.parse(readFileSync('src/server/db/migrations/meta/_journal.json', 'utf8'));
  const sql = journal.entries.map(entry => readFileSync(`src/server/db/migrations/${entry.tag}.sql`, 'utf8')).join('\n');
  assert.ok(/CREATE TABLE\s+"humans"/i.test(sql));
});
