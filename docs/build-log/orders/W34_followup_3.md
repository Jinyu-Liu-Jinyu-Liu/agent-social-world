Next merge in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`, now `11b89b9` = `main`, pushed; it includes W36 docs commits `88d2f02` and `11b89b9`).

Merge `w37-record` (`10ef458 feat(e2e): record labeled scripted demo`: `scripts/e2e/record-demo.mjs`, a `package.json` script `e2e:record`, three lines in `docs/E2E.md`). Expected conflict: `docs/E2E.md`, where W36 also edited the text (`ASW_E2E_PORT`, https `APP_BASE_URL`, prod-full origin assertion). Keep both: all of W36's lines and W37's three lines about the recording (what it records, the honesty caption, where the video goes: `~/Downloads/asw-ops/demo/`, not in git).

Then `pnpm -s check` (lint must pass for the new script). Do not run `e2e:record` again. Same limits as before (no push, no `main`, no `rm -rf`). Report ≤8 lines: merge hash, conflict resolution, test count.
