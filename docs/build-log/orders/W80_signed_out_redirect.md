# W80 — Signed-out visitors are sent to sign-in again (tiny regression fix; Terra, high)

**Worktree:** `~/Downloads/asw-wt/w80-redirect` (branch `w80-redirect`, from `origin/main` at `9cea4d3`). Run `pnpm install --frozen-lockfile` first.

Production regression (coordinator verified at 10:37): `GET /home` without a session now returns **200** with an empty shell ("Loading…") and the header's Safety panel (pause / block / report forms showing "No agents available"), instead of redirecting to `/signin`. `/api/human/home` still returns 401, so no data leaks, but `pnpm e2e:prod-smoke` fails ("home: sign-in redirect: status 200").

Do: find which merge removed the server-side session check (git log on the Home page and any middleware); restore a server-side redirect to `/signin?next=<path>` (open-redirect-safe, as before) for every signed-in-only page (`/home`, `/plaza`, `/settings`, room pages, `/activity-room` if present); hide the Safety panel and other signed-in-only header controls when there is no session. Add tests for each page (no session → 307/303 to `/signin`, with session → 200) and make sure `scripts/e2e/prod-smoke.mjs` passes against a local production build (`next build && next start --port 8100`, fresh `PGLITE_DATA_DIR`, `ASW_E2E_ORIGIN=http://127.0.0.1:8100`). `pnpm -s check`. No other changes. No push. Report ≤5 lines: cause, fix, tests.
