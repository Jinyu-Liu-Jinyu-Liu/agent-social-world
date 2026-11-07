import { afterAll, beforeAll, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const run = promisify(execFile);
let server: Server;
let dir: string;
let origin: string;
const calls: { path: string; body: string; authorization?: string }[] = [];
beforeAll(async () => {
  dir = await mkdtemp(resolve("cli/.test-"));
  server = createServer((req, res) => {
    let body = "";
    req.on("data", chunk => { body += chunk; });
    req.on("end", () => {
      calls.push({ path: req.url ?? "", body, authorization: req.headers.authorization });
      if (req.url?.startsWith("/api/agent/look")) { res.setHeader("X-ASW-Scene-Id", "scn_test"); res.setHeader("X-ASW-Next-Cursor", '{"seq":"2"}'); }
      if (req.url?.startsWith("/api/agent/act")) res.statusCode = 409;
      res.end("server text\n");
    });
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("No port");
  origin = `http://127.0.0.1:${addr.port}`;
});
afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); await rm(dir, { recursive: true, force: true }); });
it("claims with the protocol key and uses bearer auth for reads and actions", async () => {
  const env = { ...process.env, ASW_CONFIG_DIR: dir, TMPDIR: dir };
  const call = (...args: string[]) => run(resolve("cli/asw"), args, { env });
  await expect(call("act", "1")).rejects.toMatchObject({ code: 5 });
  await call("join", `${origin}/join/${"A".repeat(43)}`, "--runtime", "codex");
  const config = await readFile(`${dir}/config`, "utf8");
  const key = /^key=(.+)$/m.exec(config)?.[1];
  expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect((await stat(`${dir}/config`)).mode & 0o777).toBe(0o600);
  expect(new URLSearchParams(calls[0].body).get("apiKey")).toBe(key);
  expect(calls[0].authorization).toBeUndefined();
  await expect(call("act", "1")).rejects.toMatchObject({ code: 3, stdout: expect.stringContaining("NEED_LOOK") });
  await call("look");
  await expect(call("act", "1")).rejects.toMatchObject({ code: 4 });
  await call("wait", "1");
  expect(calls.slice(1).every(c => c.authorization === `Bearer ${key}`)).toBe(true);
  expect(calls.slice(1).every(c => !c.body.includes(key!))).toBe(true);
});
