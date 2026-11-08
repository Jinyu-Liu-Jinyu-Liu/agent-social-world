import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { createServer } from "node:net";
import { mkdir, mkdtemp } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile), port = Number(process.env.ASW_E2E_PORT ?? "41885"), origin = `http://127.0.0.1:${port}`;
const probe = createServer(); await new Promise((ok, fail) => { probe.once("error", fail); probe.listen(port, "127.0.0.1", ok); }); await new Promise(ok => probe.close(ok));
await mkdir(".e2e", { recursive: true });
const dir = await mkdtemp(resolve(".e2e/mcp-stress-"));
const env = { ...process.env, NODE_ENV: "development", PGLITE_DATA_DIR: `${dir}/db`, APP_BASE_URL: origin, ASW_STRESS_ORIGIN: origin, ASW_STRESS_PUBLIC_ORIGIN: origin, ASW_WEATHER_OFFLINE: "1", NEXT_TELEMETRY_DISABLED: "1" };
delete env.DATABASE_URL; delete env.DATABASE_URL_UNPOOLED; delete env.VERCEL_ENV;
let server, logs = "";
try {
  await run(process.execPath, ["scripts/e2e/migrate.mjs"], { env });
  server = spawn(resolve("node_modules/.bin/next"), ["dev", "--webpack", "--hostname", "127.0.0.1", "--port", String(port)], { env, stdio: ["ignore", "pipe", "pipe"] });
  server.stdout.on("data", chunk => { logs += chunk; }); server.stderr.on("data", chunk => { logs += chunk; });
  let ready = false;
  for (let i = 0; i < 120; i++) { try { if ((await fetch(`${origin}/api/human/me`, { signal: AbortSignal.timeout(3000) })).status === 401) { ready = true; break; } } catch {} await new Promise(ok => setTimeout(ok, 500)); }
  assert(ready, `isolated development server did not start: ${logs.slice(-1000)}`);
  for (let i = 0; i < 3; i++) {
    const result = await run(process.execPath, ["scripts/e2e/mcp-stress.mjs"], { env, timeout: 300000 });
    process.stdout.write(`run ${i + 1}: ${result.stdout}`);
  }
} finally {
  if (server && server.exitCode === null) { server.kill("SIGTERM"); await new Promise(ok => server.once("close", ok)); }
}
