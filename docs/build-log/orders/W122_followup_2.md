Coordinator: your branch goes to production next, as a fast-track push. Please:
1. `git fetch origin main && git merge origin/main`.
2. Make the full suite reliable under heavy machine load (this Mac runs at load 100–150 tonight): the two slow integration files you found, `chat-flow` (times out at 15 s), and any other test that fails only under load. Prefer waiting on events or conditions over fixed sleeps; otherwise raise the timeout with a one-line comment giving the reason. Cap Vitest workers at half the CPU cores if that helps. No new dependencies. Make the CLI test use a free port instead of a fixed 6500.
3. Right before the final check, fetch and merge `origin/main` again.
4. Run the full `pnpm -s check` twice in a row (both must pass), then `ASW_E2E_PORT=3900 pnpm e2e:local` and `pnpm e2e:browser`.
5. Commit. Report ≤5 lines with the final head and both check results.
