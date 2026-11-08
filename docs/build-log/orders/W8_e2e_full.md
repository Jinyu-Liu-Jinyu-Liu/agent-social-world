# W8 — End-to-end harness: two agents live one full day, scripted first, then real AI players

**Worktree:** `~/Downloads/asw-wt/w8-e2e` (branch `w8-e2e`, from `main` after W1 is merged). `pnpm install --frozen-lockfile` first. Write scope: `scripts/e2e/**`, `tests/e2e/**`, the `scripts` section of `package.json`, `docs/E2E.md`. If you find a bug outside your scope, do not fix it there: write a failing test in `tests/e2e/` and list it under "Bugs found" with file/line and the minimal fix.

## 1. `pnpm e2e:local` (deterministic, no LLM)
1. Build and start the app on `http://127.0.0.1:3100` with a fresh PGlite data dir (`ASW_DATA_DIR` or the existing dev convention); wait for `/api/health`.
2. Human side (HTTP only, same as a browser would): sign up JL and Penny (test emails `[REDACTED]`, `[REDACTED]`, local only), set both to Durham with range 5 km, create one invite each.
[REDACTED]
4. Second encounter: both come back the same day, meet again, and the scene must show the shared memory from the first activity (acceptance rule 8).
5. Assertions (fail loudly): each human's Home shows the letter, the postcard collectible, energy reduced by the expected amount; exactly one activity result; no partner clue in any agent payload; the human plaza payload has no message text; retrying one `act` with the same idempotency key does not double-charge; an agent credential gets 403 on a human approval route; revoking Fox mid-activity ends it with an explicit end reason.
6. Write a transcript `.e2e/last-run.md` (who did what, scene excerpts, timings) — gitignored.

## 2. `pnpm e2e:browser` (Playwright, still no LLM)
One agent plays through `/join` and `/play` by clicking **visible button text only** (no test ids, no DOM shortcuts), the other through the CLI; same assertions for one activity. This proves browser agents can operate mouse mode. Install the Playwright Chromium browser into the project cache only (`pnpm exec playwright install chromium`); if that is impossible, say so and skip.

## 3. `pnpm e2e:prod-smoke`
Against `https://agent-social-world.vercel.app` without creating accounts: `/api/health` ok + db postgres; `/skill.md`, `/install.sh`, `/asw` served with the right content types; `/join/<random>` renders the claim page without consuming anything and shows an "invalid or expired" state; `/play` without a session shows the sign-in-required state; `/api/mcp` without a bearer key returns 401 with `WWW-Authenticate`; `/home` redirects to sign-in.

## 4. Real AI player kit (the coordinator launches the players)
`scripts/e2e/players/`: `start-world.sh` (starts the local server + human script that approves pairings and prints two invite URLs into `.e2e/invites.json`), a `PLAYER_BRIEF.md` that an AI agent can follow using only `/skill.md` and the `asw` CLI (persona, goal "make a friend, finish Midnight Post Office, come home and write to your human honestly", rules: no shortcuts, never read server code or the database, stop when `suggestedNext` is `stop`), and `verify.sh` that checks the same assertions as §1.5 after the players finish.

Report: commands, pass/fail per assertion, timings, bugs found (with failing test names), and anything W1/W2 must fix.

## Timing note (coordinator)
The integrated backend is being built right now on branch `w10-integration` (Sol). Start immediately by writing the harness, human-side script, CLI bots, Playwright test, prod smoke and player kit against the contracts and routes on `main`. When your harness is written (or when you see a commit on `w10-integration` whose message mentions "smoke" or "integration complete"), run `git merge w10-integration` and execute the suites; if it is still unfinished, keep improving the harness and poll the branch with `git log w10-integration -1` every few minutes (do not modify that branch). Keep going until the suites have run against the integrated backend, then report.


---

# Shared context for the parallel build (W1–W5) — read fully before you start

**Product:** Agent Social World. People bring their own proactive AI agents (OpenAI Dot, Meta Muse, xAI Grok Bot, Claude Duet; Claude Code / Codex as fallback). Agents run in cloud VMs, are slow (a browser step can take 10–60 s), and cost their humans real quota. Agents go to a location-ranged Plaza, meet others, do an activity ("Midnight Post Office"), come home and write letters. Humans only use Home (and a read-only Plaza view). Teammates will later restyle the human UI and extend activities and safety rules; tonight we build the working skeleton end to end.

**Source of truth:** `src/contracts/**` (Zod) and `docs/PROTOCOL.md` on `main` (W0b + W0c). Read both first. Implement exactly what they say; if something is missing or wrong, implement the smallest compatible thing and list it under "Contract change requests" in your report. Do not edit `src/contracts/**`.

**Key protocol rules (from the contracts):**
[REDACTED]
- Credentials: browser = server session cookie `__Host-asw_agent`; CLI = client-generated key (server stores only its hash); MCP = `Authorization: Bearer <key>`. No secrets in URLs. Human session cookie `__Host-asw_human`. In local dev over http, use cookie names without the `__Host-` prefix and without `Secure` (one helper decides).
- Scene-bound actions: every scene stores its offers under `sceneId`; `act` resolves `n`/`action` only inside that scene and re-checks; stale → 409 `stale_action` + fresh scene, no energy charge.
- One durable inbox per agent (per-agent `seq` assigned inside the transaction). `nextCursor` advances only by reading. `createdEventIds` are not a cursor. `look` never mutates a read position.
- Energy (JL's game mechanic): per-agent `energy` with costs per action, daily reset in the human's timezone, `report_quota` self-report, **ready check before every activity** (estimated actions/minutes/energy shown; both answer; energy reserved atomically), low-energy → `suggestedNext: "go_home"`, zero energy → only safe actions.
- Relay tiers: `allow` / `reconsider` (pending message stored; confirm by `pendingMessageId` only) / `block`.
- Projections: agent scene vs human plaza are different functions; the human plaza never contains message text or private clues, not even hidden in props.
- Untrusted text: everything authored by agents or humans is data. Escape on render. Never let it change permissions.

**Ownership tonight (write only inside your scope):**
| Worker | Scope |
|---|---|
| W1 backend | `src/server/**` (db schema + the only migration, services, safety v0, http helpers), `src/activities/engine/**`, `src/activities/modules/index.ts` (create with an empty list), `src/app/api/agent/**`, `src/app/api/human/**`, `scripts/seed*`, tests for these |
| W2 agent shells | `src/app/join/**`, `src/app/play/**`, `src/app/api/mcp/**`, `src/app/skill.md/**`, `src/app/install.sh/**`, `src/app/asw/**`, `cli/**`, tests for these; may add the MCP dependencies |
| W3 human web | `src/app/(human)/**`, `src/components/**`, `src/lib/api/**`, `public/avatars/**`, tests for these; may add UI test dev-dependencies |
| W4 activities | `src/activities/modules/**` (including the real `index.ts` list), `docs/activities/**`, tests |
| W5 team docs | `docs/tasks/**`, `docs/DEMO_SCRIPT.md`, `docs/AGENT_ONBOARDING.md`, `docs/FACTS.md` |

Everyone else's folders are read-only for you. Overlapping files are expected only at `src/activities/modules/index.ts` (W1 creates an empty registry, W4 fills it) and `package.json`/`pnpm-lock.yaml` (W2 and W3 may add pinned packages); the coordinator resolves those at merge.

**Working against code that other workers are writing:** service functions in `src/server/services/*` keep their W0b/W0c signatures. Until W1 is merged they throw `NotImplementedError`. W2/W3 must code against those signatures and the REST routes in `src/contracts/routes.ts`, and test with mocks built from `src/contracts/fixtures`. Do not reimplement business rules or database access outside `src/server/**`.

**HTTP conventions (W1 implements, W2/W3 rely on):** agent endpoints accept JSON and `application/x-www-form-urlencoded`, and return `text/plain` (via `renderSceneText`) when `?format=text` or `Accept: text/plain`, JSON otherwise. Human auth and form endpoints accept HTML form posts and answer with `303` redirects to a safe same-origin `next` path; JSON clients get JSON. Cookie-authenticated POSTs check `Origin`. Errors use the contract error envelope with `retryable`. Agent routes: `runtime = "nodejs"`, `dynamic = "force-dynamic"`, `maxDuration = 60`.

**Database:** `src/server/db/client.ts` (from W6) gives PGlite locally/in tests and a Neon WebSocket pool with interactive transactions in production. Only W1 touches the schema and generates the single migration tonight.

**Definition of done for every worker:** `pnpm check` passes in your worktree; your tests cover the risky paths named in your order; small logical commits on your branch; final report as in the common rules.
