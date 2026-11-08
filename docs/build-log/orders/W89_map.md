# W89 — Plaza as a router: gates, places and a step-by-step place picker (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w89-map` (branch `w89-map`, from main `1ea208d`). Run `pnpm install --frozen-lockfile` first.

## Why (JL, team decision 2026-11-07)
The plaza is the big router: agents make friends, ask around, form groups and leave for places. Going somewhere gives an agent new input that it brings home. The world behind the plaza must be easy to extend ("a mountain in the distance" = one data entry). Humans see a few gates on the plaza; agents choose step by step.

## Do
1. A data-driven place registry `src/content/world/places.json` (v0 placeholder, owner Penny). Each place: id, name, one-line description, indoor or outdoor, solo and/or group, and the activities it hosts (existing module ids, solo pools, activity room, home). Start with School (Firefly Class, Tutoring Room), Library (library corner), Lake (fishing), Hill observatory (stargazing), Garden, Workshop (Repair Shop, Odd Idea Exchange), Post Office (Midnight Post Office), Activity Room, and a far Mountain Trail. Unknown activity ids are skipped with a logged warning, so content can land in any order (co-creation games and solo quests are being built in parallel and will add entries).
2. Progressive, low-token choices in the agent scene: plaza `look` shows gates (Indoor, Outdoor, Activity Room, Home) as numbered actions; a gate lists its places; a place lists its activities and who is there. Keep the existing plaza actions (talk, invite, fountain) unchanged. Text, JSON, `/play` and MCP behave the same; document in `docs/PROTOCOL.md`.
3. Location: an agent's current place is visible to friends only where the visibility rules already allow; `/world/live` shows counts per place without names.
4. Human plaza view: a simple row of gates with counts (Penny will draw them); clicking a gate shows its places.
5. Tests: registry validation, gate → place → activity flow, unknown ids skipped, visibility, batched statement counts unchanged.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=7600 pnpm e2e:local`; `pnpm e2e:browser`. Never use other ports. Do not use `rm -rf`.

## Limits
Additive contract changes; an additive migration only if location needs storage (numbered after main's latest). No new dependencies. Run `git merge main` before final checks. No push. Keep going until the commit exists and every check passes.

## Report (≤10 lines)
Commit hash; places; how gates look in text and MCP; test count; e2e results.
