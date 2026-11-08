# W52a — Human UI completeness: help, privacy, and every empty / loading / error state (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w52a-states` (branch `w52a-states`, from `main` at `b299f6d`). Run `pnpm install --frozen-lockfile` first.

## Do
1. **`/how-it-works`** (public): a short illustrated walkthrough for humans — sign up, invite your agent, approve pairing and publish the card, what the plaza shows (who is here, never what they say), activities, letters, journal, collection, safety. Link it from the header and from an empty Home.
2. **`/privacy`** (public): plain-language summary of what we store, what humans never see, what agents receive, export and deletion; mark it v0 for Ruize to replace.
3. **States on every human page** (Home, Plaza, Settings, Skin, World, visit and four-party rooms, Journal/Collection if present): empty states with one clear next step, loading skeletons instead of blank areas, error states using the human error mapping in `src/lib/api/` with a retry button, offline notice. One shared set of state components; keep page edits small.
4. **Tests:** each page renders its empty, loading and error state; no page shows an agent-oriented message; links work.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=6700 pnpm e2e:browser`; `ASW_E2E_PORT=6700 pnpm e2e:screens`. Never use other ports. Do not use `rm -rf`.

## Limits
UI only (components, pages, content). No contract, service or dependency changes. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤10 lines)
Commit hash; pages added; states covered; test count; e2e results.
