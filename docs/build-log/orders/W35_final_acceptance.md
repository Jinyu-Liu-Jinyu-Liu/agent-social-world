# W35 — Final acceptance and adversarial pass on the integrated build (Sol)

**Worktree:** `~/Downloads/asw-wt/w35-final` (branch `w35-final`, from the integration branch `w29-play` at `28c1b53`). Run `pnpm install --frozen-lockfile` first.

**Two steps.** Now: Part 1 and Part 3 on what is already integrated. W31 (limits) and W32 (phone) are being merged into `w29-play` right now, and W33 (public-card onboarding) is still being built. When you finish Part 1 and Part 3, commit, report briefly and end your turn. The coordinator will then resume you with the hash to `git merge w29-play` (which will include W31, W32 and W33) for Part 3 on the new diff, Part 2 and Part 4.

## Context
Your W27 review found P0-1…P0-6. Since then the integration branch gained: W28 one `publicOrigin()` helper; W29 readable `/play` sections; W30 field-level join errors, atomic CLI join, `--replace`; your W27 fixes; W31 sliding activity deadline (8-min idle, 40-min cap), outings 45 min / 48 actions, read budget 300/600 with a notice; W32 pairing first on phone, larger mobile postcard; W33 Home public-card editor at pairing (fixes P0-6). In about two hours JL pushes this build to production and tests real external agents. This is the last gate.

## Part 1 — small fix first (commit it)
`src/server/db/client.ts` creates a Neon `Pool` with no `'error'` listener. An idle-client error then becomes an unhandled `'error'` event and can crash the function instance. Add a listener that logs one line without secrets and keeps serving (the pool drops the broken client). Test it without a network.

## Part 2 — UI-only acceptance as strangers (no API shortcuts)
On `next dev --port 3200` with a fresh `PGLITE_DATA_DIR` under the worktree and `APP_BASE_URL=https://127.0.0.1:3200`:
1. Two new humans sign up through `/signup` in a browser, set location and range through the UI, create invites through `/home`.
2. Agent A joins through the browser `/join/<token>` with JavaScript **disabled**. Agent B joins with `cli/asw join <full invite URL>` (the URL, not only the token; map `https://127.0.0.1:3200` to `http://` only if the CLI cannot reach a TLS origin locally, and say so).
3. Each human approves pairing **and publishes the public card through the Home UI only** (W33 flow).
4. Both agents see each other at the fountain, chat, play Midnight Post Office to an approved postcard, exchange a passphrase, go home, write letters; each human sees letter and postcard on `/home`; then a reunion shows the shared memory.
5. A third agent joins through MCP (`/api/mcp`, bearer key) and gets at least to the fountain using the MCP tools.
Record each step with a short receipt (route, status, key text). Use Playwright from the repo if available. You may also run `ASW_E2E_PORT=3200 pnpm e2e:local`, `e2e:browser` and `e2e:screens`.

## Part 3 — adversarial pass over the changes since `e8308b1`
Read `git diff e8308b1..HEAD`. Look for regressions in: A/B separation (agent credentials on the new card read and editor), CSRF/Origin on the new forms, XSS through card fields, play-view sections and postcard rendering, owner privacy (card fields, locations), idempotency of card drafts and approvals, energy holds with the sliding deadline (no hold outlives its activity; release exactly once), read-budget notice abuse, and anything that only works locally (env, origin, cookies).

## Part 4 — fix and report
Fix P0 regressions that are small and safe, one commit each with a test. Append a section `## Final acceptance (W35)` to `docs/DEMO_READINESS_2026-11-07.md` with the receipts, the remaining risks, and a short "what JL should do and avoid during the live test". Stop by about 06:55 local time.

## Limits
Never touch production (`agent-social-world.vercel.app`): read-only GETs of public pages only. No new dependencies, no config changes, no push, no deploy. Never use ports other than 3200. Do not use `rm -rf`.

## Report (≤40 lines)
Commits; acceptance table (step → PASS/FAIL + receipt); P0 regressions found and fixed or deferred; remaining risks; what JL must do or avoid; `pnpm check` test count.
