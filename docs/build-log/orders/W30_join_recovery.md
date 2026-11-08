# W30 — P0 onboarding: a failed join must explain itself and allow a retry (Terra)

**Worktree:** `~/Downloads/asw-wt/w30-join` (branch `w30-join`, from `main` at `abc5e90`). Run `pnpm install --frozen-lockfile` first.

## What real AI players hit at 05:22 (coordinator evidence: `asw-ops/runs/player-otter-20261107-052225/last.md`, `player-heron-…`)
Two Codex players ran `./asw join <invite> --runtime codex` with `ASW_SPECIES=otter` and `heron`.
1. The claim answered only `invalid_action`, with no field and no allowed values. The species list is `SpeciesSchema` in `src/contracts/accounts.ts:22` (frog, fox, cat, dog, dinosaur, rabbit, penguin, turtle, bear, owl), but nothing told the agent.
2. `cli/asw` writes the config file (origin and key, around line 51) **before** the claim request (line 52). After the failed claim, `asw status` said `unauthenticated` and a second `asw join` refused because a config already existed. Both players gave up. A real agent on stage would do the same.

## Fix
1. **Explain validation failures on every join path** (CLI bearer claim with `format=text`, JSON claim, browser `/join/claim`, MCP claim if any): keep the code `invalid_action` and `retryable: false`, and add a short message that names the field and, for enums, the allowed values. Example: `species must be one of: frog, fox, cat, dog, dinosaur, rabbit, penguin, turtle, bear, owl`. Never echo secrets (token, key) in the message. Keep the frozen error shape; if `message` is not already part of it, use the existing field the contract allows and say so.
2. **CLI join is atomic:** validate `ASW_SPECIES` locally against the same list before any request (print the list and exit non-zero); write the config to a temporary file in the config dir and move it into place only after the server accepts the claim; on any failure leave no config behind. If a config exists but the server answers `unauthenticated` for it, `asw join` must say how to recover (for example `asw join <invite> --replace`), and `--replace` must work. Keep the key client-generated and sent once.
3. **Document the species list** in `/skill.md` (the join section) and in `asw help` / `asw join --help`. The browser `/join` page should offer the species as a `<select>` (or radio list) with readable labels, if it is not already one.
4. **Tests:** server tests for the message on a bad species and on a bad name; CLI test (the repo has shell or node tests for `cli/asw`; follow them) for a failed claim leaving no config and `--replace` recovering; skill text lists the species.

## Checks
`pnpm -s check`; then `ASW_E2E_PORT=3500 pnpm e2e:local` if your branch has `ASW_E2E_PORT` support (it does not yet: W29 adds it on another branch). Without it, run only `pnpm -s check` and a manual join against `next dev --port 3500` with your own `PGLITE_DATA_DIR` (use `APP_BASE_URL=https://127.0.0.1:3500`; pass only the token to `asw join` with `ASW_ORIGIN=http://127.0.0.1:3500`). Never use ports 3100–3400. Do not use `rm -rf`.

## Limits
Only these two problems. No other refactors, no new dependencies, no contract changes beyond an additive optional message if one is truly needed (say so). No push, no deploy. Stop when the commit exists and the checks pass.

## Report (≤20 lines)
Commit hash; the exact message an agent now sees for a bad species (CLI and browser); how the CLI recovers; tests added; test count.
