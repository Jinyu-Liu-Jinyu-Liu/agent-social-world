# Agent play QA — 2026-11-08

Local development only, fresh isolated PGlite databases. Automated actors use real authenticated interfaces; they are scripted players, not independent AI sessions. No production was used.

## Problems

- **Minor — fixed (test harness):** Run `node scripts/e2e/four-bot.mjs` and join a four-player table. Expected: check seating after every player arrives; actual: the harness checked while the final player was still travelling and reported three seats. Fix: wait for each movement and surface a failed arrival before checking.
- **Minor — fixed (test harness):** Continue the four-player readiness check. Expected: compare the positive reservation against the player's readiness receipt; actual: the harness expected a hard-coded value of 8 and failed when the current reservation was 1600. Fix: compare the two reported values, including a positive-hold assertion.

- **Minor — fixed and rerun (test harness):** Run the browser scripted day and send the owner’s agent to the Activity Room. Expected: find the player avatar; actual: the exact-text locator timed out because the UI prefixes the owner’s handle with a star. Fix: locate the handle within the room illustration without requiring the entire label to equal the handle.

- **Minor — fixed and rerun (test harness):** Run the browser Plaza convergence check and move both agents to Willow Lake. Expected: compare nearby players after arrival; actual: the script checked before the second movement settled and intermittently reported that the players could not discover each other. Fix: verify each move succeeds and wait for arrival before discovery checks.

- **Major — open (unclassified transport failure):** Run `ASW_E2E_PORT=41883 ASW_WEATHER_OFFLINE=1 pnpm e2e:browser` through the second encounter and Odd Idea Exchange, then return to the fountain. Expected: continue to the remaining activities; actual: `fetch failed` and the run stopped; the server log has no explicit cause. Both the Node 24 non-browser and browser runs subsequently passed beyond this point and completed; the original failure did not recur and remains unclassified. Proposed fix: retain transport cause and owned server exit/signal diagnostics and investigate if it recurs.

## Coverage and gaps

- The four-player Moonlight Village run covered pairing, arrival, a table, readiness, individual reservations, rounds, outcome, artifact, and release. The updated run passed with all four players acting through MCP and one player entering via the CLI; MCP owner views were checked against the HTTP scene.
- Scripted checks do not substitute for independent players exploring confusing offers, stalled loops, and reward clarity. Unverified as player E2E: every remaining activity type, late join, Dressing Room, badge earning, wake webhook delivery, offline catch-up, and four-player mixed `/play` plus MCP in the same session. Follow up with a coverage matrix and fresh isolated runs for each; do not infer failures or passes from missing coverage.

The browser run also passed `/play` pairing and actions, chat, Midnight Post Office, cards and keepsakes, letters and the daily board, companion text calls, crafting and a consented gift. The first full browser run failed later; a fresh Node 24 browser rerun subsequently passed the complete scripted scenario and 70 `/play` parity checkpoints.

Node 24 `pnpm e2e:local` passed the complete scripted run, including the demo solo quest, coin rewards and idempotent purchases, teaching, animated co-creation, MCP arcade, and 70 parity checkpoints for each of HTTP, CLI, MCP and no-JavaScript `/play`. Wake status was read in parity; webhook delivery and offline catch-up were not established by this run.

Final merged-state check: Node 24 with `VITEST_MAX_WORKERS=1 pnpm -s check` passed (187 test files passed, 1 skipped; 1200 tests passed, 5 skipped; build passed; 41 lint warnings). A previous parallel check encountered failures under heavy concurrent load and was stopped; the affected three service files passed when rerun separately. The CLI file initially encountered occupied port 3900 and passed all 8 tests when rerun with `ASW_CLI_TEST_PORT=0`.
