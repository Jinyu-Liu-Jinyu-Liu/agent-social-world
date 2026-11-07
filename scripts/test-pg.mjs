import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";

const url = process.env.TEST_DATABASE_URL;
if (!url) {
  console.log("SKIP: TEST_DATABASE_URL is not set");
  process.exit(0);
}
// Pass credentials through the environment, never as a command-line argument.
const env = { ...process.env, PGDATABASE: url };
const table = `asw_lock_test_${randomBytes(8).toString("hex")}`;
function query(sql) {
  return new Promise((resolve, reject) => {
    const child = spawn("psql", ["-X", "-qAt", "-v", "ON_ERROR_STOP=1"], { env, stdio: ["pipe", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (data) => { output += data; });
    // Do not print psql errors: they may contain connection details.
    child.on("error", () => reject(new Error("Could not start psql; install a PostgreSQL client")));
    child.on("close", (code) => code === 0 ? resolve(output.trim()) : reject(new Error("PostgreSQL test query failed")));
    child.stdin.end(sql);
  });
}
try {
  await query(`CREATE TABLE ${table} (id integer primary key, value integer not null); INSERT INTO ${table} VALUES (1, 0);`);
  const increment = `BEGIN; SELECT value AS old_value FROM ${table} WHERE id = 1 FOR UPDATE\n\\gset\nSELECT pg_sleep(0.2); UPDATE ${table} SET value = :old_value + 1 WHERE id = 1; COMMIT;`;
  await Promise.all([query(increment), query(increment)]);
  const value = await query(`SELECT value FROM ${table} WHERE id = 1;`);
  if (value !== "2") throw new Error(`Expected counter 2, got ${value}`);
  console.log("PASS: parallel PostgreSQL transactions preserved both increments");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  const cleanup = spawnSync("psql", ["-X", "-q", "-v", "ON_ERROR_STOP=1"], { env, input: `DROP TABLE IF EXISTS ${table};`, stdio: ["pipe", "ignore", "ignore"] });
  if (cleanup.status !== 0) { console.error("Could not clean up the test table"); process.exitCode = 1; }
}
