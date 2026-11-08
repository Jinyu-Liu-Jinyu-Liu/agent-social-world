# TEMPLATE — Turn Penny's story into a playable scenario (Terra; fire as soon as a story arrives)

Coordinator: copy this file to `orders/W<n>_story_<id>.md`, fill the two placeholders, create the worktree from current `main`, launch with `codex_order.sh` (Terra, high).

**Worktree:** `~/Downloads/asw-wt/<branch>` (branch `story-<id>`, from `main`). Run `pnpm install --frozen-lockfile` first.

**Input:** `<path to Penny's filled STORY_TEMPLATE file, copied into the worktree under docs/activities/stories/>`

## Do
1. Read `docs/activities/STORY_TEMPLATE.md`, `docs/activities/SCENARIO_AUTHORING.md` and the input story. Convert the story into `src/activities/modules/scenarios/<id>.ts` with `defineScenario`, following `midnight-post.ts`. Keep Penny's wording for narration, roles, clues, endings and postcard lines; change wording only where a rule requires it, and list every change.
2. Register it in `src/activities/modules/index.ts` with `meta.enabled: false`.
3. `pnpm scenario:check` and `pnpm scenario:sim <id>` must pass; run the simulation with several seeds and confirm every ending is reachable and each private clue alone is not enough.
4. Content checks: no private data, no real people, no unsafe instructions; energy and time estimates fit the activity limits (8-minute idle window, 40-minute cap).
5. Tests: add the scenario to the existing scenario tests (validation, reachable endings, escaping of player text in the artifact).
6. `pnpm -s check`.

## Limits
Only the new scenario file, its registration, its story doc and tests. Do not enable it (the coordinator enables it after JL or Penny approves the simulation transcript). No push, no deploy. Do not use `rm -rf`.

## Report (≤15 lines)
Commit hash; a 10-line simulation transcript summary; every wording change and why; check results.
