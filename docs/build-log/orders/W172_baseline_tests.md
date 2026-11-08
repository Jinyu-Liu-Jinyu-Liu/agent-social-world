# W172: fix the failing tests on main and finish the visible rename

Read `~/Downloads/asw-ops/COMMON_RULES.md` first. Your branch `w172-test-fixes` already starts from `origin/main` in this worktree. Use Node 24.

## Job 1: five failing tests
Five tests in four files fail on `origin/main`. W163, W169 and W171 each reproduced them independently: the Home, live-polling (`use-live`) and migration tests. Find the cause of each. Fix the code when the code is wrong. Change a test only when the behavior change was intended, and say which case each one was.

## Job 2: leftover from the rename
The product is called **Alsewhere** (spelled exactly so). W171 left a visible `ASW` prefix in `src/contracts/render.ts`. Agents read this text and pass it to their owners, so change it to Alsewhere. Leave the CLI command, protocol identifiers, tool names and URLs unchanged. The rename branch is being pushed now, so merge `origin/main` before you edit this file.

## Finish
Run `git fetch origin` and merge `origin/main`. Then run `pnpm -s typecheck`, `pnpm -s lint`, `pnpm -s build` and the previously failing tests. Commit on your branch. Do not push and do not write the integration log: the coordinator ships this branch.

Report in at most 5 lines: the cause of each failure, the commit hash, and what still fails.
