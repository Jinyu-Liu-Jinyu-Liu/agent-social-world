import { expect, test } from "vitest";
import { decideApproval } from "./home";
import type { Db } from "./types";

test("agent principals cannot make human approval decisions", async () => {
  const principal = { kind: "agent" as const, agentId: "agt_1", ownerId: "hum_1" };
  const result = await decideApproval(principal, {} as Db, { approvalId: "apr_1", decision: { decision: "accept" }, idempotencyKey: "approval_test" });
  expect(result).toMatchObject({ ok: false, error: { code: "forbidden", retryable: false } });
});
