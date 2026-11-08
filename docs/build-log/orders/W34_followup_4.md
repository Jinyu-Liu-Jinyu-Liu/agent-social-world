More merges in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`, now equal to `main` = `906b4fc`; main has W41 skin slots, W42 story/rule inputs, W43 human error messages and W44 activity pack).

1. **Test timeout first (one small commit):** many workers run on this Mac at once and the default 5-second Vitest timeout fails healthy tests under load. In the Vitest config, set `testTimeout` to 20000 and `hookTimeout` to 20000, and nothing else. Commit: `test: raise vitest timeouts for shared-machine load`.
2. Merge `w46-stats` (`62b8515`: `/world`, `/api/world`, schema map, `pnpm db:map`, screenshot of `/world`).
3. Merge `w48-pitch` (`2dc183e`: `docs/pitch/PITCH_V0.md`, docs only).
4. **Migration rule for this and every later merge:** several parallel branches each add their own `0004_*.sql` and edit `meta/_journal.json`. When a merge brings a second migration with a number already used, do not keep two files with the same number: keep the first one, remove the incoming migration files and its journal entry, merge `schema.ts`, then run `pnpm db:generate` to produce the next numbered migration from the combined schema, and check that its SQL contains exactly the incoming branch's intended changes. Write this rule in `docs/E2E.md` or `src/server/db/README.md` (wherever migrations are documented) in five lines.
5. Run `pnpm -s check`, `ASW_E2E_PORT=3900 pnpm e2e:local`, `ASW_E2E_PORT=3900 pnpm e2e:browser`. Fix only merge-caused failures.

Same limits as before (no push, do not touch `main`, no `rm -rf`, port 3900 only). Report ≤10 lines: commit and merge hashes, conflicts and resolutions, test count, e2e results.
