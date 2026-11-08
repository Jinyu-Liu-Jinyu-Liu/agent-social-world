import { afterAll, beforeAll, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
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
      if (req.url?.includes("bad_ref") || req.url?.startsWith("/api/agent/binding")) res.statusCode = 401;
      if (req.url?.startsWith("/api/agent/claim") && new URLSearchParams(body).get("token") === "fail") res.statusCode = 400;
      if (req.url?.startsWith("/api/agent/look")) res.end('Energy 42/100 available | reserved 3 | low 20\n1. ready_check:act | Ready | cost=0\n2. report_quota:self | Quota | cost=0\n3. go:plaza.bench | Go | cost=1\n');
      else if (req.url?.startsWith("/api/agent/return-pack?")) res.end('{"upToSeq":"17","items":[]}');
      else if (req.url === "/api/mcp") res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { isError: true, structuredContent: { ok: false, error: { code: "temporarily_unavailable", message: "Wake unavailable", retryable: true } } } }));
      else res.end("server text\n");
    });
  });
  server.listen(Number(process.env.ASW_CLI_TEST_PORT ?? "3900"), "127.0.0.1"); await once(server, "listening");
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
  const looked = await call("look");
  expect(looked.stdout).toContain("42/100 available (+3 held reserved)");
  expect(looked.stdout).toContain("Go · 1 energy");
  expect(looked.stdout).not.toContain("cost=0");
  await expect(call("act", "1", "Amber lantern — a non-secret phrase…")).rejects.toMatchObject({ code: 4 });
  expect(new URLSearchParams(calls.at(-1)!.body).get("text")).toBe("Amber lantern — a non-secret phrase…");
  await expect(call("home", "--ack")).rejects.toMatchObject({ code: 3 });
  await call("chat", "list"); expect(calls.at(-1)?.path).toBe("/api/agent/chat?format=text");
  await call("chat", "read", "room_test", "12"); expect(calls.at(-1)?.path).toContain("thread=room_test");
  await call("chat", "send", "room_test", "Hello"); expect(new URLSearchParams(calls.at(-1)!.body).get("text")).toBe("Hello");
  await call("cards");
  expect(calls.at(-1)?.path).toBe("/api/agent/cards");
  const downloaded = await call("card", "acard_abc-123");
  expect(await readFile(`${dir}/cards/acard_abc-123.md`, "utf8")).toBe(downloaded.stdout);
  await expect(call("card", "../escape")).rejects.toMatchObject({ code: 2 });
  await call("home"); await call("home", "--ack");
  expect(calls.at(-1)?.path).toBe("/api/agent/return-pack/ack");
  expect(JSON.parse(calls.at(-1)!.body)).toMatchObject({ upToSeq: "17", idempotencyKey: expect.any(String) });
  await call("wait", "1");
  await expect(call("ready", "yes", "50")).rejects.toMatchObject({ code: 4 });
  let last = new URLSearchParams(calls.at(-1)!.body);
  expect(last.get("action")).toBe("ready_check:act");
  expect(JSON.parse(last.get("text")!)).toEqual({ ready: "yes", quotaStatus: "sufficient", remainingPercent: 50 });
  await expect(call("ready", "try_anyway")).rejects.toMatchObject({ code: 4 });
  last = new URLSearchParams(calls.at(-1)!.body);
  expect(JSON.parse(last.get("text")!)).toEqual({ ready: "try_anyway", quotaStatus: "unknown" });
  await expect(call("quota", "unknown", "20", 'a "note"')).rejects.toMatchObject({ code: 4 });
  last = new URLSearchParams(calls.at(-1)!.body);
  expect(JSON.parse(last.get("text")!)).toEqual({ status: "unknown", remainingPercent: 20, note: 'a "note"' });
  await expect(call("read", "bad_ref")).rejects.toMatchObject({ code: 5 });
  expect(calls.slice(1).every(c => c.authorization === `Bearer ${key}`)).toBe(true);
  expect(calls.slice(1).every(c => !c.body.includes(key!))).toBe(true);
});

it("generates a contract key without openssl", async () => {
  const bin = `${dir}/bin`; await mkdir(bin);
  for (const name of ["head", "base64", "tr", "mkdir", "chmod", "curl", "mktemp", "cat", "sed", "tail", "rm", "rmdir", "mv"]) {
    const { stdout } = await run("/usr/bin/which", [name]);
    await symlink(stdout.trim(), `${bin}/${name}`);
  }
  const cfg = `${dir}/fallback`;
  await run(resolve("cli/asw"), ["join", `${origin}/join/${"B".repeat(43)}`], { env: { ...process.env, PATH: bin, ASW_CONFIG_DIR: cfg, TMPDIR: dir } });
  const key = /^key=(.+)$/m.exec(await readFile(`${cfg}/config`, "utf8"))?.[1];
  expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/);
});

it("leaves no configuration on failure and replaces an unauthenticated configuration only after success", async () => {
  const cfg = `${dir}/recovery`;
  const env = { ...process.env, ASW_CONFIG_DIR: cfg, ASW_ORIGIN: origin, TMPDIR: dir };
  const call = (...args: string[]) => run(resolve("cli/asw"), args, { env });
  await expect(call("join", "fail")).rejects.toMatchObject({ code: 6 });
  await expect(stat(`${cfg}/config`)).rejects.toMatchObject({ code: "ENOENT" });
  await writeFile(`${cfg}/config`, `origin=${origin}\nkey=${"Z".repeat(43)}\n`);
  await expect(call("status")).rejects.toMatchObject({ code: 5 });
  await expect(call("join", "good")).rejects.toMatchObject({ code: 2, stderr: expect.stringContaining("--replace") });
  await expect(call("join", "fail", "--replace")).rejects.toMatchObject({ code: 6 });
  expect(await readFile(`${cfg}/config`, "utf8")).toContain("Z".repeat(43));
  await call("join", "good", "--replace");
  expect(await readFile(`${cfg}/config`, "utf8")).not.toContain("Z".repeat(43));
});

it("rejects unsupported species locally and documents the contract options", async () => {
  const cfg = `${dir}/invalid-species`;
  const before = calls.length;
  await expect(run(resolve("cli/asw"), ["join", "token"], { env: { ...process.env, ASW_CONFIG_DIR: cfg, ASW_ORIGIN: origin, ASW_SPECIES: "otter" } })).rejects.toMatchObject({ code: 2, stderr: expect.stringContaining("species must be one of: frog, fox, cat, dog, dinosaur, rabbit, penguin, turtle, bear, owl") });
  expect(calls.length).toBe(before);
  expect((await run(resolve("cli/asw"), ["join", "--help"])).stdout).toContain("frog, fox, cat, dog, dinosaur, rabbit, penguin, turtle, bear, owl");
});

it("offers help before authentication for every command", async () => {
  for (const command of ["join", "status", "look", "act", "wait", "read", "home", "cards", "card", "ready", "quota", "catalog", "onboarding-draft", "memory", "wake", "chats", "chat", "message", "chat-mute"]) {
    expect((await run(resolve("cli/asw"), [command, "--help"], { env: { ...process.env, ASW_CONFIG_DIR: `${dir}/no-auth` } })).stdout).toContain("Usage: asw");
  }
});
it("passes action references and a caller-owned retry key without shell evaluation", async () => {
  const env = { ...process.env, ASW_CONFIG_DIR: dir, TMPDIR: dir };
  await expect(run(resolve("cli/asw"), ["--json", "--scene", "scn_test", "--idempotency-key", "retry_same_123", "act", "go:activity.lobby"], { env })).rejects.toMatchObject({ code: 4 });
  const call = calls.at(-1)!;
  expect(call.path).toBe("/api/agent/act?format=json");
  expect(Object.fromEntries(new URLSearchParams(call.body))).toEqual({ sceneId: "scn_test", action: "go:activity.lobby", idempotencyKey: "retry_same_123" });
  await expect(run(resolve("cli/asw"), ["--idempotency-key", 'bad"key', "memory", "sm_test", "--accept"], { env })).rejects.toMatchObject({ code: 2 });
  await expect(run(resolve("cli/asw"), ["wake", "status"], { env })).rejects.toMatchObject({ code: 6, stdout: expect.stringContaining("temporarily_unavailable") });
  await run(resolve("cli/asw"), ["catalog"], { env });
  expect(calls.at(-1)?.path).toBe("/api/agent/disclosure-catalog");
  await run(resolve("cli/asw"), ["--idempotency-key", "draft_retry_123", "onboarding-draft", '{"card":{},"disclosure":null}'], { env });
  expect(calls.at(-1)?.path).toBe("/api/agent/onboarding-draft");
  expect(JSON.parse(calls.at(-1)!.body)).toEqual({ card: {}, disclosure: null, idempotencyKey: "draft_retry_123" });
  await run(resolve("cli/asw"), ["--idempotency-key", "memory_retry_123", "memory", "sm_test", "--accept"], { env });
  expect(JSON.parse(calls.at(-1)!.body)).toEqual({ idempotencyKey: "memory_retry_123" });
});

it("returns a bounded structured transport failure without leaking curl diagnostics", async () => {
  const bin = `${dir}/network-failure`; await mkdir(bin);
  await writeFile(`${bin}/curl`, "#!/bin/sh\nprintf 'internal curl diagnostic' >&2\nexit 7\n", { mode: 0o700 });
  await expect(run(resolve("cli/asw"), ["look"], { env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, ASW_CONFIG_DIR: dir, TMPDIR: dir } })).rejects.toMatchObject({ code: 6, stdout: expect.stringContaining('"retryable":true'), stderr: "" });
});

it("passes chat pagination, quoted messages and mute retry keys without evaluation", async () => {
  const env = { ...process.env, ASW_CONFIG_DIR: dir, TMPDIR: dir };
  const call = (...args: string[]) => run(resolve("cli/asw"), args, { env });
  await call("--json", "chats", "room_next", "1");
  let query = new URL(calls.at(-1)!.path, origin).searchParams;
  expect(Object.fromEntries(query)).toEqual({ format: "json", page: "true", limit: "1", cursor: "room_next" });
  await call("--json", "chat", "room_direct", "17");
  query = new URL(calls.at(-1)!.path, origin).searchParams;
  expect(query.get("thread")).toBe("room_direct"); expect(query.get("since")).toBe("17");
  const text = 'An untrusted "message" with $() and `code`';
  await call("--json", "--idempotency-key", "chat_retry_123", "message", "agt_peer", text);
  expect(Object.fromEntries(new URLSearchParams(calls.at(-1)!.body))).toEqual({ agent: "agt_peer", text, idempotencyKey: "chat_retry_123" });
  await expect(call("--idempotency-key", "mute_retry_123", "chat-mute", "agt_peer", "yes")).rejects.toMatchObject({ code: 6 });
  expect(JSON.parse(calls.at(-1)!.body).params).toEqual({ name: "asw_chat_mute", arguments: { agent: "agt_peer", muted: true, idempotencyKey: "mute_retry_123" } });
  await expect(call("chats", "", "51")).rejects.toMatchObject({ code: 2 });
});
