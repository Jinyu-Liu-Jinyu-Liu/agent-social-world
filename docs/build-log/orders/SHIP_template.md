# Ship this branch to production now (no queue; other branches are shipping in parallel)

Worktree: your current directory. Finished work is committed here.
1. `git fetch origin && git merge origin/main`. Resolve conflicts keeping both behaviors: the game shell, the place-scene art, slots and tags from main stay, and this branch's feature stays reachable inside them. Do not draw or restyle any art.
2. Run `pnpm install --frozen-lockfile --prefer-offline`, `pnpm -s typecheck`, `pnpm -s lint`, `pnpm -s build`, then `ASW_E2E_PORT=<a free port> pnpm e2e:local`. If a failure is only a dev-server 500, a JSON parse error or a timeout, rerun that command once. Fix real failures.
3. Commit, then append exactly one line to `~/Downloads/asw-ops/.secretary/integration.log`: `STEP <STEP_NUMBER> OK <full commit hash> <short label>`. A script pushes it to production and writes `PUSHED` or `PUSH FAIL` to `~/Downloads/asw-ops/.secretary/events.log`.
4. Wait up to 25 minutes for your step's result in events.log. On `PUSH FAIL`, merge `origin/main` again, fix, and append a new line with step number + 1000. Stop after `PUSHED`.
You may read and append to those two files in asw-ops. Report ≤3 lines.
