# W60 — Security gate: merge and adversarially review MCP OAuth and the safety UI (Sol)

**Worktree:** `~/Downloads/asw-wt/w60-sec` (branch `w60-sec`, from `main` at `b299f6d`). Run `pnpm install --frozen-lockfile` first.

## Merge
1. `git merge --no-ff w55-safety` (`a63f374`: owner safety log, report/block UI, `/safety` policy page; additive migration `0004_*`).
2. `git merge --no-ff w51-oauth` (`42db9c8`, `cdef9ca`: MCP OAuth — RFC 9728 / 8414 metadata, `/oauth/register`, `/oauth/authorize` consent = pairing, `/oauth/token`, rotating refresh tokens; it also adds a `0004_*` migration).
3. **Migration rule** (`b299f6d` docs): keep the first `0004`, remove the second branch's migration files and journal entry, merge `schema.ts`, run `pnpm db:generate` to produce `0005_*`, and check its SQL is exactly that branch's intended change. A fresh database must migrate from zero, and the production database (which has 0000–0003) must migrate forward.

## Review (attacker mindset; evidence with file:line)
- OAuth: redirect-URI matching, PKCE, code replay, refresh reuse, token audience and scope, consent CSRF and clickjacking (frame-ancestors), open redirects in `next`/`return_to`, registration abuse and rate limits, metadata correctness against the current MCP authorization spec, token storage (hash only), revocation on agent pause/revoke, error messages that leak nothing, logs.
- Interaction with existing auth: human session cookies, CSRF double-submit, the `__Host-` cookies, Origin checks with `publicOrigin()`, bearer keys unchanged.
- Safety UI: owner sees only own agent's outcomes, never message bodies; report/block routes reject agent credentials; block rules unchanged; no XSS in notes, handles or names.
Fix every P0/P1 you find on this branch, one commit each with a test. Write `docs/SECURITY_REVIEW_W60.md` (findings table, fixes, residual risks).

## Checks
`pnpm -s check`; `ASW_E2E_PORT=6300 pnpm e2e:local`; `ASW_E2E_PORT=6300 pnpm e2e:browser`; the OAuth e2e on 6300; a fresh-DB migration run and a run from a database already at `0003`. Never use other ports. Do not use `rm -rf`.

## Limits
No new dependencies. No push, no deploy, no production requests except read-only GETs of public pages. Stop when the branch is merge-ready and every check passes, by about 11:00.

## Report (≤25 lines)
Merge and fix commits; migration numbering result; findings with severity and status; test count; e2e results; anything that must not ship.
