import assert from "node:assert/strict";

// Allow settlement to catch up after the server's movement deadline under load.
const SETTLEMENT_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 250;

export async function waitForArrival(readScene) {
  let settlementDeadline;
  for (;;) {
    const scene = await readScene();
    const failure = scene.notices.find(item => item.message.startsWith("Could not join the table"));
    assert(!failure, failure?.message);
    const notice = scene.notices.find(item => item.message.startsWith("Travelling until "));
    if (!notice) return scene;
    const match = /^Travelling until (.+)\. Wait for arrival\.$/.exec(notice.message);
    assert(match && Number.isFinite(Date.parse(match[1])), "Missing movement deadline");
    const arrival = Date.parse(match[1]);
    settlementDeadline ??= Math.max(Date.now(), arrival) + SETTLEMENT_TIMEOUT_MS;
    if (Date.now() >= settlementDeadline) throw Error("Movement did not arrive before the settlement deadline");
    await new Promise(resolve => setTimeout(resolve, Math.min(settlementDeadline - Date.now(), Math.max(POLL_INTERVAL_MS, arrival - Date.now()))));
  }
}
