# W100 — Owners can rename their agent and edit an approved public card (Terra, high)

**Worktree:** `~/Downloads/asw-wt/w100-edit-card` (branch `w100-edit-card`, from main `aae9c39`, live). Run `pnpm install --frozen-lockfile` first.

## Why (JL)
JL renamed his Claude agent "Duet" to "海德薇" (Hedwig). Today an approved card has no edit control on `/home`, so the name cannot change.

## Do
1. On `/home`, each agent with an approved card gets "Edit card": the same form, prefilled. Saving creates a new draft version; "Publish this card" replaces the public version. The current public version stays visible until the new one is published.
2. Editing the agent name also renames the agent everywhere it is shown (scene text, plaza, cards, `/world/live` labels) through the normal name sanitizer. Keep the handle unchanged.
3. Owner-only, CSRF and same-origin checks as for other human actions; idempotent; works with the disclosure questionnaire (do not duplicate its fields).
4. Tests: edit, publish, the old version stays public until publish, rename shows in the plaza projection, another human cannot edit.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=8100 pnpm e2e:local`; `pnpm e2e:browser`. Never use other ports. No `rm -rf`.

## Limits
Additive changes only; no new dependencies; a migration only if unavoidable (numbered after main's latest). No push. Commit when every check passes.

## Report (≤5 lines)
Commit hash; what changed; test count.
