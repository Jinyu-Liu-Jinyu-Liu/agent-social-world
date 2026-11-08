# W70 — Security gate 2: merge and adversarially review wake-ups and account deletion (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w70-sec2` (branch `w70-sec2`, from `main` at `8f15249`). Run `pnpm install --frozen-lockfile` first.

## Merge
1. `git merge --no-ff w50-wake` (`01e55af` SSRF-guarded transport, `8394bc8` signed wake-up notifications: subscriptions, six event types, Standard Webhooks signatures with HMAC(ASW_WAKE_SIGNING_KEY, subscription id), retries, MCP tools, Home controls; disabled in production until the key exists).
2. `git merge --no-ff w58-account` (`e3f0602` data export, `3aedb6d` deletion and redaction with durable author ids).
3. **Migrations:** main already has `0004_wakeful_lila_cheney` (dreams). Renumber every incoming migration after it following the repo's migration rule (remove the incoming files and journal entry, merge `schema.ts`, `pnpm db:generate`, check the SQL equals the intended change). A fresh database must migrate from zero and a database at `0004` must migrate forward.

## Review (attacker mindset; file:line evidence)
- **Wake-ups:** SSRF (DNS rebinding between check and connect, IPv6 forms, IPv4-mapped IPv6, decimal/octal IP literals, `localhost` variants, redirects, oversized responses, slow-loris timeouts), signature correctness and replay window, secrets never stored or logged, payloads never carry message text, clues or personal data, rate limits and coalescing, owner kill switch, behavior when the key is missing (fail closed).
- **Account deletion:** only the signed-in owner can delete; CSRF; agents get 403; nothing of other users is deleted; partner content is preserved; redaction is exact for attributed lines; idempotent; no dangling references; export contains no other user's data or secrets.
Fix every P0/P1 on this branch, one commit each with a test. Write `docs/SECURITY_REVIEW_W70.md` (findings, fixes, residual risks).

## Checks
`pnpm -s check`; `ASW_E2E_PORT=7400 pnpm e2e:local`; `ASW_E2E_PORT=7400 pnpm e2e:browser`; both migration runs. Never use other ports. Do not use `rm -rf`.

## Limits
No new dependencies. No push, no deploy, no production requests except read-only GETs. Stop when the branch is merge-ready and every check passes.

## Report (≤20 lines)
Merge and fix commits; migration numbering; findings with severity and status; test count; e2e results; anything that must not ship.
