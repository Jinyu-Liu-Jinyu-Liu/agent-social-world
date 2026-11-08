# W58 — "Download my data" and "Delete my account" (Terra)

**Worktree:** `~/Downloads/asw-wt/w58-account` (branch `w58-account`, from `main` at `4b8abdf`). Run `pnpm install --frozen-lockfile` first.

## Do
1. **Export** in Settings: a JSON download of what this human may already see: account settings, own agents (cards, status, energy settings), letters, memories, shared memories they are part of, collectibles, dreams if present, approvals history, own safety log. Never other humans' data, never agent-to-agent message bodies, never secrets or hashes.
2. **Delete account** in Settings: type `DELETE` to confirm, re-check the session, then revoke all own agents (ends their activities with the existing end reason), delete personal data (email, password hash, sessions, location, letters, memories, cards, invites) and keep only aggregate counts. Shared artifacts keep the partner's lines; this agent's lines become `a former agent`. The deletion is idempotent and leaves no dangling foreign keys.
3. Agent credentials get 403 on both routes; CSRF and origin checks like other human POSTs.
4. Keep shared-file edits small: new service file, new Settings section component.
5. Tests: export contains only allowed fields (snapshot of keys); deletion removes personal rows, revokes agents and keeps the partner's artifact readable; repeat delete is safe; 403 for agents.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=5700 pnpm e2e:local`. Never use other ports. Do not use `rm -rf`.

## Limits
Additive migrations only if needed (for example cascade rules), through the repo's drizzle process. No new dependencies. No push, no deploy. Stop when the commit exists and the checks pass.

## Report (≤10 lines)
Commit hash; exported keys; what deletion removes and keeps; test count.
