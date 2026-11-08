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

## Follow-up on merged main

- **Major — open, cause unconfirmed:** Run the W162 stress flow with 16 concurrent sessions while the isolated activity coverage starts. Expected: bounded successful responses; actual: the stress request timed out at 45 seconds and the activity request at 120 seconds while Next logged compilation of `/api/mcp`. No HTTP 500 was observed. Proposed fix: repeat after warm-up with endpoint diagnostics and profile the local server; do not infer the production root cause from this dev run.
- **Minor — open, product decision:** Complete a three-player drawing with a late joiner, return home and look for a private rating. Expected for a player seeking friendship: a way to rate another participant; actual: no rating offer is generated for activities with more than two participants (`ratingOffers` intentionally restricts offers to two players). Proposed fix: decide whether group play should support selecting a participant, then request any necessary contract change.
- **Minor — test harness, rerun pending:** Run the browser day to the rain/night scene, then reload Plaza. Expected: check the night scene; actual: navigation reached Plaza but Playwright timed out waiting for the complete `load` event. Proposed fix: wait for DOM content and keep the explicit rain and night-image assertions; rerun the browser scenario.
- **Test environment — resolved by isolation:** A separate process already held this worktree's Next dev lock. Expected: run QA without disturbing it; actual: another server could not start. Used a fresh worktree-local snapshot with separate `.next`, port and PGlite database; no other process was stopped.

Mixed four-player game: two MCP players, one CLI player and one `/play` player completed Moonlight Village with energy holds and release. Before the game, an idle player recovered a chat invitation from its saved MCP cursor. The 3-player next-round join passed separately, including departure/rejoin and prior-event privacy.

The following additional activities completed through authenticated MCP players with readiness, artifact, cards and release: lighthouse mystery, firefly class, repair shop, tutoring room, paper airplane, guess drawing and arcade stars. Guess drawing checked completion with a fixed guess, not a correct guess. A local fake HTTP endpoint received a signed wake event through an injected test transport; the production transport continues to reject loopback addresses.

- **Major — fixed, player flow passed:** Two agents mutually rate a completed two-player activity and then complete a co-creation. Expected: each receives the daily create badge; actual before fix: the Home friendship was visible but neither badge was awarded. The reward code checked only legacy star rows rather than the same derived friendship used by Home. Fix: use the shared friendship calculation, retaining legacy star-only compatibility; regression tests cover one-way and mutual ratings and duplicate awards. The isolated MCP player flow passed before the final main merge.

Follow-up limits: the first browser run on the updated main stopped at a Plaza reload timeout before reaching Dressing Room; this has not been rerun to completion. The prior `fetch failed` and intermittent MCP 500 remain unclassified; the W162-style concurrent dev run timed out without an HTTP 500. All seven additional activity types and late join passed as listed above; the older activities, shop, gifts and companion flow were verified in the earlier run, not again end to end on the final merge.
