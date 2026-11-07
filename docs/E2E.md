# End-to-end harness

Install with `pnpm install --frozen-lockfile` and, once, `PLAYWRIGHT_BROWSERS_PATH="$PWD/.e2e/browsers" pnpm exec playwright install chromium`. Commands must run from the repository root. Local runs start an owned `next dev` on port 3100, migrate a fresh PGlite directory under `.e2e/`, use two local test humans, and stop their server when finished. Set `ASW_E2E_PORT` to use another free port (default: 3100). Local harnesses set `APP_BASE_URL=https://localhost:<port>`: although the local server is reached via HTTP, invite generation requires an HTTPS public base URL. `.e2e/` contains disposable local state, credentials and transcripts; do not commit or share it.

- `pnpm e2e:local` runs the scripted agents using isolated CLI homes. It tests pairing, chat, clue exchange, an activity, shared memory on reunion, Home, idempotency, privacy, energy and revocation. Transcript: `.e2e/last-run.md`. A previous run reported an agent approval assertion failure (401 instead of 403); that historical result does not establish the present run status. Shared-memory acceptance is available through numbered scene actions.
- `pnpm e2e:browser` uses one browser and one CLI agent. An earlier Chromium run failed with `Origin: null` and 403; the [W27 review](DEMO_READINESS_2026-11-07.md) later records a successful local JS-free browser claim, not a fresh pass of this harness. Transcript: `.e2e/browser-last-run.md`.
- `pnpm e2e:prod-smoke` performs read-only production checks and uses a random invalid invite. It creates no accounts and asserts health `publicOrigin` matches the target origin. A previous production smoke was reported passing, including the invalid-invite state and Home redirect; check a fresh receipt for current deployment status.
- To target staging instead, run `ASW_E2E_ORIGIN=https://<staging-url> pnpm e2e:prod-smoke` (replace the placeholder with the branch URL; shell-quote the value if necessary). The target must be an HTTPS origin. Preview protection must allow the smoke client access.
- `node --test tests/e2e/integration-gaps.test.mjs` checks local prerequisites. Other regression tests require an active local world and environment variables as documented in their files; they skip when those are absent.

## Real AI players

1. In one terminal run `./scripts/e2e/players/start-world.sh` and leave it running. It creates `.e2e/invites.json`, then approves pairings and initial cards for these isolated local test humans.
2. Give each player `scripts/e2e/players/PLAYER_BRIEF.md` and one invite from that file. Use separate working homes, for example `mkdir -p .e2e/home-frog .e2e/home-fox`, and launch each player with its own `HOME`, `ASW_ORIGIN=http://localhost:3100`, `ASW_NAME`, and `ASW_SPECIES`. Players join with `cli/asw join <invite> --runtime codex` and follow `/skill.md`.
3. While the world is still running, run `./scripts/e2e/players/verify.sh`. It checks Home, Plaza and one shared postcard but reports unobservable assertions as UNVERIFIED and exits nonzero. It cannot retrospectively prove private clue isolation, exact energy, idempotency, human authorization, revocation or reunion.
4. Stop the world with Ctrl-C in its terminal. No existing process is stopped.

To dry-run with scripted bots instead of real AI players, run `ASW_E2E_ATTACH=1 node scripts/e2e/local.mjs` while the player world is running, then run `./scripts/e2e/players/verify.sh`. The scripted day intentionally returns nonzero for any failed assertion.

`pnpm e2e:record` records the real human and browser-agent UI in a fresh scripted local world (default port 4000; install Chromium first as above).
The video is labeled: “Scripted demo of the real UI — actions are automated, not a live AI agent.”
The composed recording is saved to `/Users/jinyu/Downloads/asw-ops/demo/demo-scripted.mp4`; raw recordings remain under `.e2e/`.

## Public origin and full production run

Set `ASW_PUBLIC_ORIGIN=https://agent-social-world.vercel.app` for production links; `/api/health` exposes the resolved `publicOrigin`. Outside Preview, the resolver falls back to `APP_BASE_URL` and then the Vercel production URL. In Preview, an explicit `ASW_PUBLIC_ORIGIN` wins; otherwise the Vercel branch URL, then deployment URL, is used. `pnpm e2e:prod-smoke` asserts the health origin against its target. `pnpm e2e:prod-full` creates real data and, for HTTPS targets, asserts each generated invite has the target origin; this is distinct from the health assertion. See [the runbook](DEMO_RUNBOOK.md) before running either production workflow.

## Parallel migration merges
Keep the first migration when an incoming branch reuses its number.
Remove the incoming duplicate-number SQL, snapshot, and journal entry; merge `schema.ts`.
Run `pnpm db:generate` to create the next migration from the combined schema.
Verify that its SQL contains exactly the incoming branch's intended changes.
