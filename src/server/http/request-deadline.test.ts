import { afterEach, expect, test, vi } from "vitest";
import { checkRequestDeadline, isRequestTimeout, RequestDeadlineError, withRequestDeadline } from "./request-deadline";
import { guardQueries, limitTransactions } from "../db/request-limits";

afterEach(() => vi.useRealTimers());
test("an uncooperative dependency is bounded and its continuation cannot issue a late write", async () => {
  vi.useFakeTimers();
  let resume!: () => void;
  const query = vi.fn(async (query: unknown) => { void query; return {}; });
  const client = guardQueries({ query });
  let late!: Promise<unknown>;
  const operation = withRequestDeadline(async () => {
    await new Promise<void>(resolve => { resume = resolve; });
    late = client.query("UPDATE agents SET energy_current = 0" as never);
    return late;
  });
  const failed = expect(operation).rejects.toBeInstanceOf(RequestDeadlineError);
  await vi.advanceTimersByTimeAsync(25_000);
  await failed;
  resume();
  await vi.advanceTimersByTimeAsync(0);
  await expect(late).rejects.toBeInstanceOf(RequestDeadlineError);
  expect(query).not.toHaveBeenCalled();
});

test("expired transactions roll back rather than committing a late callback", async () => {
  vi.useFakeTimers();
  const commit = vi.fn(), rollback = vi.fn(), execute = vi.fn(async (query: unknown) => { void query; return {}; });
  const db = limitTransactions({ transaction: async (body: (tx: { execute: typeof execute }) => Promise<unknown>) => {
    try { const result = await body({ execute }); commit(); return result; }
    catch (error) { rollback(); throw error; }
  } });
  let resume!: () => void;
  const operation = withRequestDeadline(() => db.transaction(async () => new Promise<void>(r => { resume = r; })));
  const failure = expect(operation).rejects.toBeInstanceOf(RequestDeadlineError);
  await vi.advanceTimersByTimeAsync(25_000); await failure;
  resume(); await vi.advanceTimersByTimeAsync(0);
  expect(commit).not.toHaveBeenCalled(); expect(rollback).toHaveBeenCalledOnce();
  expect(execute.mock.calls[0][0]).toBeDefined();
});

test("wrapped PostgreSQL lock, statement and deadlock failures are retryable", () => {
  for (const code of ["55P03", "57014", "25P03", "40P01"]) expect(isRequestTimeout({ cause: { code } })).toBe(true);
  expect(isRequestTimeout({ cause: new Error("Query read timeout") })).toBe(true);
  expect(isRequestTimeout({ code: "23505" })).toBe(false);
  expect(() => checkRequestDeadline()).not.toThrow();
});

test.each(["execute", "select"] as const)("the real action entry point returns a retryable result for a hanging %s dependency", async hanging => {
  const { act } = await import("../services/world");
  vi.useFakeTimers();
  vi.stubEnv("MODEL_ARMOR_ENABLED", "0");
  try {
    const db = { execute: () => hanging === "execute" ? new Promise<never>(() => {}) : Promise.resolve({ rows: [] }), select: () => ({ from: () => ({ where: () => new Promise<never>(() => {}) }) }) } as unknown as Parameters<typeof act>[1];
    const action = act({ kind: "agent", agentId: "agt_a", ownerId: "hum_a" }, db, { sceneId: "scn_wait", action: "report_quota:self", text: '{"status":"unknown"}', idempotencyKey: "w144_hanging" });
    const result = expect(action).resolves.toMatchObject({ ok: false, error: { code: "temporarily_unavailable", retryable: true }, energyCharged: 0 });
    await vi.advanceTimersByTimeAsync(25_000);
    await result;
  } finally { vi.unstubAllEnvs(); }
});
