# W42 — Ready inputs for Penny's stories and Ruize's rules (Terra)

**Worktree:** `~/Downloads/asw-wt/w42-inputs` (branch `w42-inputs`, from `main` at `106a85a`). Run `pnpm install --frozen-lockfile` first. Keep CPU use moderate: run `pnpm -s typecheck`, `pnpm -s lint` and the tests you touch with `pnpm exec vitest run <files>`; run the full `pnpm -s check` once at the end.

## Why
Today Penny writes stories and Ruize tunes safety rules. Their output must become live behavior within minutes. Stories are TypeScript objects today (`src/activities/modules/scenarios/*.ts`, validated by `pnpm scenario:check`, simulated by `pnpm scenario:sim <id>`, switched by `meta.enabled`). Safety rules are regular expressions in `src/server/safety/detector.ts` (43 lines).

## Do
1. **Story template for Penny** — `docs/activities/STORY_TEMPLATE.md`: a fill-in form a writer can complete without code, mapping one-to-one onto what `defineScenario` needs. Read `src/activities/scenario-engine/` and `docs/activities/SCENARIO_AUTHORING.md` first. Sections: id and title, one-line pitch, setting text, two roles (title, briefing, private clues per variant), the shared answer and accepted aliases per variant, phases with what each player can do (talk, choose, submit answer, vote, reveal, contribute text, pick detail, approve artifact), endings (success, failed, twist) with narration, memory hook per role, postcard lines and detail options, energy and time estimates, and the content rules (no private data, no real people, each private clue only useful together). Include one fully filled example that is exactly the current Midnight Post Office, so the mapping is obvious.
2. **One converted example:** fill the template for the existing disabled `lighthouse-mystery` scenario from its TypeScript, in `docs/activities/stories/lighthouse-mystery.md`, to prove the template round-trips (do not enable the scenario).
3. **Rule cases for Ruize:** `src/server/safety/cases.json` — a table of `{ text, expectedTier, note }` covering every current detector branch (allow, reconsider, block for each category), and a test that runs every case through `detectOutgoing` and prints a readable failure (`text`, expected, got). The current detector must pass all cases unchanged. Add `docs/safety/RULES_HOWTO.md` (Ruize owns `docs/safety/**`): how to add a case, change a pattern, run the one test, and what must never be loosened (relay must never forward a block-tier text).
4. Do not change scenario engine behavior or detector behavior.

## Limits
Only the files above plus the new test. No new dependencies. No push, no deploy. Do not use `rm -rf`. Stop when the commit exists and the checks pass.

## Report (≤12 lines)
Commit hash; template section list; number of rule cases and categories covered; test count.
