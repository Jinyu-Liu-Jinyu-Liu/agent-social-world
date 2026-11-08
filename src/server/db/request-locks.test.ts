import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdir, mkdtemp } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:net";
import { expect, test } from "vitest";
import { TRANSACTION_LIMITS_SQL } from "./request-limits";

// Independent PostgreSQL sessions are essential: PGlite serializes clients and
// cannot reproduce a held row lock. No shared database or credentials are used.
const hasPostgres = spawnSync("postgres", ["--version"]).status === 0;
test.skipIf(!hasPostgres)("held readiness/energy row lock times out, rolls back, and permits retry", async () => {
  await mkdir(".data", { recursive: true });
  const dir = await mkdtemp(resolve(".data/w144-pg-"));
  const probe = createServer();
  await new Promise<void>(r => probe.listen(0, "127.0.0.1", r));
  const port = (probe.address() as { port: number }).port;
  await new Promise<void>(r => probe.close(() => r()));
  const run = (command: string, args: string[]) => {
    const result = spawnSync(command, args, { encoding: "utf8" });
    if (result.status !== 0) throw Error(`${command} failed: ${result.stderr}`);
  };
  run("initdb", ["-D", dir, "-A", "trust", "-U", "asw_test", "--no-locale", "-E", "UTF8"]);
  run("pg_ctl", ["-D", dir, "-l", `${dir}/server.log`, "-o", `-h 127.0.0.1 -p ${port} -k ${dir}`, "-w", "start"]);
  const clients: ChildProcessWithoutNullStreams[] = [];
  const session = () => {
    const child = spawn("psql", ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", String(port), "-U", "asw_test", "postgres"]);
    clients.push(child);
    let serial = 0;
    return { query: (sql: string) => new Promise<string>((resolveQuery, reject) => {
      const marker = `done_${++serial}`;
      let output = "", errors = "";
      const clean = () => { child.stdout.off("data", data); child.stderr.off("data", error); child.off("close", close); };
      const data = (chunk: Buffer) => { output += chunk.toString(); if (output.includes(marker)) { clean(); resolveQuery(output.slice(0, output.indexOf(marker)).trim()); } };
      const error = (chunk: Buffer) => { errors += chunk.toString(); };
      const close = () => { clean(); reject(Error(errors || "PostgreSQL session closed")); };
      child.stdout.on("data", data); child.stderr.on("data", error); child.once("close", close);
      child.stdin.write(`${sql}\n\\echo ${marker}\n`);
    }) };
  };
  try {
    const holder = session(), writer = session();
    await holder.query("CREATE TABLE readiness (id int primary key, energy int, ready text); INSERT INTO readiness VALUES (1, 8200, 'pending'); BEGIN; SELECT * FROM readiness WHERE id=1 FOR UPDATE;");
    const started = Date.now();
    await expect(writer.query(`BEGIN; ${TRANSACTION_LIMITS_SQL}; UPDATE readiness SET energy=energy-200, ready='try_anyway' WHERE id=1; COMMIT;`)).rejects.toThrow(/lock timeout/);
    expect(Date.now() - started).toBeLessThan(25_000);
    await holder.query("COMMIT;");
    const retry = session();
    expect(await retry.query("SELECT energy || ':' || ready FROM readiness WHERE id=1;")).toBe("8200:pending");
    await retry.query(`BEGIN; ${TRANSACTION_LIMITS_SQL}; UPDATE readiness SET energy=energy-200, ready='try_anyway' WHERE id=1; COMMIT;`);
    expect(await retry.query("SELECT energy || ':' || ready FROM readiness WHERE id=1;")).toBe("8000:try_anyway");
    expect(await retry.query("SHOW lock_timeout;")).toBe("0");
    // Simulate a killed HTTP handler leaving an open transaction. The server
    // reaps it independently of JavaScript, while a separate long query is bounded.
    const abandoned = session(), slow = session();
    await abandoned.query(`BEGIN; ${TRANSACTION_LIMITS_SQL}; UPDATE readiness SET energy=1 WHERE id=1;`);
    await expect(slow.query(`BEGIN; ${TRANSACTION_LIMITS_SQL}; SELECT pg_sleep(9); COMMIT;`)).rejects.toThrow(/statement timeout/);
    await retry.query(`BEGIN; ${TRANSACTION_LIMITS_SQL}; SELECT * FROM readiness WHERE id=1 FOR UPDATE; COMMIT;`);
    expect(await retry.query("SELECT energy || ':' || ready FROM readiness WHERE id=1;")).toBe("8000:try_anyway");
  } finally {
    for (const child of clients) child.stdin.end();
    run("pg_ctl", ["-D", dir, "-m", "fast", "-w", "stop"]);
  }
}, 60_000);
