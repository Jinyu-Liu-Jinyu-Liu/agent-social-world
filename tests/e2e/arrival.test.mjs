import { test } from "node:test";
import assert from "node:assert/strict";
import { waitForArrival } from "../../scripts/e2e/arrival.mjs";

test("arrival waits for movement settlement after its deadline", async () => {
  let reads = 0;
  const scene = await waitForArrival(async () => ({ notices: ++reads < 3 ? [{ message: `Travelling until ${new Date(0).toISOString()}. Wait for arrival.` }] : [] }));
  assert.equal(reads, 3);
  assert.deepEqual(scene.notices, []);
});

test("arrival exposes failed joins and malformed movement deadlines", async () => {
  await assert.rejects(waitForArrival(async () => ({ notices: [{ message: "Could not join the table on arrival" }] })), /Could not join the table/);
  await assert.rejects(waitForArrival(async () => ({ notices: [{ message: "Travelling until invalid. Wait for arrival." }] })), /Missing movement deadline/);
});
