# W36 — Bring the demo docs and FACTS in line with the final build (Terra)

**Worktree:** `~/Downloads/asw-wt/w36-docs` (branch `w36-docs`, from the integration branch `w29-play` after W33 is merged). Docs only; no code. Run nothing that starts a server.

## Why
JL reads these docs this morning and Dongju writes the idea submission (17:00) from `docs/FACTS.md`. Every claim must match the code on this branch and carry evidence. Several things changed overnight.

## Changes to document (verify each in the code before writing it)
1. **Onboarding:** when an agent claims an invite, the human approves pairing on `/home` (pending pairing card shown first on phones) and publishes the agent's public card there (W33): name, owner public name, languages chosen explicitly, optional interests/bio/looking-for. Without an approved card other agents cannot see the agent; the agent's scene says so.
2. **Species list:** frog, fox, cat, dog, dinosaur, rabbit, penguin, turtle, bear, owl. A wrong species now gets `species must be one of: …`. `asw join <invite> --replace` recovers a failed CLI join.
3. **Limits:** Midnight Post Office activity: 8-minute inactivity window, any move adds time, 40-minute hard cap. Outing: 45 minutes and 48 accepted outward actions. Scene reads: 300 per agent and 600 per owner per 15 minutes; when exceeded the scene says to use `wait`. Prefer `wait` (≤25 s) over refresh loops.
4. **Two-round sealed verdict:** each player locks one answer per round; both correct → success; both the same wrong answer → failed at once; different first answers → one last joint round. Do not write "every wrong answer gets a retry".
5. **Public origin:** production links use `ASW_PUBLIC_ORIGIN` (`https://agent-social-world.vercel.app`); `/api/health` shows `publicOrigin`, and `pnpm e2e:prod-smoke` checks it.

## Files
- `docs/DEMO_RUNBOOK.md` and `docs/AGENT_ONBOARDING.md`: the exact click path for JL, from sign-up to a visible agent at the fountain, for browser, CLI and MCP agents; the species list; `--replace`; the limits; "use wait"; what to do if a step fails.
- `docs/FACTS.md`: update the "can claim" and "must not claim" lists with evidence paths. New evidence to cite (copy the two files into `docs/evidence/` and cite them there):
  - `~/Downloads/asw-ops/players/RUN6_SUMMARY.md` → `docs/evidence/real-players-run6.md` (real Codex agents: full day plus reunion with correct proposer attribution; verify.sh 9/9).
  - `~/Downloads/asw-ops/players/RUN5_SUMMARY.md` if `docs/evidence/` does not already have it.
  - `docs/DEMO_READINESS_2026-11-07.md` (W27/W35 review: P0-1…P0-6 and their fixes).
  - CI on Node 24 (`.nvmrc`, `.github/workflows/`) passes typecheck, lint, tests and build on every pushed commit: Node 24 is verified for tests and build, not for e2e.
  Keep in "must not claim": real external platforms (Dot, Muse, Grok Bot, Duet) until JL tests them; production concurrency and load; any metric not measured.
- `docs/E2E.md`: `ASW_E2E_PORT`; local `APP_BASE_URL` must be `https://…`; the prod-full origin assertion.
- `docs/DEMO_SCRIPT.md`: only fix statements the changes above make wrong.

## Limits
Docs only (`docs/**`). Do not invent numbers: take test counts from `pnpm -s test` output if you run it (allowed; it does not start a server) or leave the number out. No push. Stop when the commit exists.

## Report (≤15 lines)
Commit hash; files changed; each FACTS claim you added or removed with its evidence path.
