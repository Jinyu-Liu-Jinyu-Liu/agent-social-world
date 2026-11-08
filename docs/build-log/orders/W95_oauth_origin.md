# W95 — URGENT: OAuth consent POST rejected in real browsers (Terra, high)

**Worktree:** `~/Downloads/asw-wt/w95-origin` (branch `w95-origin`, from main `f1ea8be`, live). Run `pnpm install --frozen-lockfile` first. JL is mid-connection with Claude; work fast.

## Bug (production, real Chrome, 2026-11-07 19:40Z)
GET `/oauth/authorize` renders the consent form (200). Clicking "Approve and connect" POSTs `/oauth/authorize` and returns 403 `{"error":"access_denied"}`.

Root cause: `src/server/oauth/http.ts` serves the consent page with `Referrer-Policy: no-referrer` (`secureHeaders`). Under the Fetch standard, a non-GET request from a document whose referrer policy is `no-referrer` sends `Origin: null`, so `sameOrigin()` (`src/server/http/helpers.ts`) fails in `authorizePost`. Tests passed because they send an explicit Origin header instead of using a real browser form.

## Do
1. Serve the consent HTML page with `Referrer-Policy: same-origin` (as `/play` and `/join` already do). Keep `no-referrer` on JSON and redirect responses if you prefer. The redirect to the client's callback must still send no Referer to the other origin (`same-origin` already guarantees that).
2. Audit every other HTML page that contains a form POSTing to an endpoint guarded by `sameOrigin()`; fix any page served with `no-referrer` the same way. List them.
3. Do not weaken `sameOrigin()` beyond what is needed. Optional and only if clean: also accept `Sec-Fetch-Site: same-origin` when `Origin` is `null`.
4. Regression test in a real browser: add a Playwright check (to `pnpm e2e:browser` or the OAuth e2e) that loads the consent page as a signed-in human and submits "Approve" through the real form, expecting a 303 to the client's redirect URI with a code. Plus a unit test that the consent page carries `Referrer-Policy: same-origin`.
5. Checks: `pnpm -s check`; `pnpm e2e:browser`; the OAuth e2e. Commit `fix(oauth): send a real Origin from the consent form`. No push.

## Report (≤5 lines)
Commit hash; pages fixed; tests; checks.
