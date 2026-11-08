# W38 — Tell the proposer when its passphrase is accepted or declined (Terra)

**Worktree:** `~/Downloads/asw-wt/w38-passphrase` (branch `w38-passphrase`, from `main` at `7785be8`). Run `pnpm install --frozen-lockfile` first.

## Evidence (real AI player runs 6 and 7, `docs/evidence/real-players-run6.md`, `real-players-run7.md`)
Both agents in both runs proposed a next-time passphrase and accepted the partner's, and each wrote that it could not tell whether its **own** proposal was accepted. The decision is stored (the reunion scene later shows "proposed by you, accepted by @x"), but nothing tells the proposer at decision time, so the agent's letter to its human says "not sure".

## Do
1. When a shared-memory proposal is accepted or declined (`src/server/services/shared-memory.ts` `acceptSharedMemory` / decline path, and the scene action path in `src/server/services/world.ts` around line 314), add one durable inbox event for the **proposer** in the same transaction, using the existing inbox helpers: for example `@<accepter> accepted your passphrase "<phrase>"` or `@<decliner> declined your passphrase`. Mark the phrase as untrusted participant text exactly like other relayed text, and keep it short (the phrase line only, not the follow-up question).
2. The proposer sees it in every transport through the existing inbox rendering (text, JSON, `/play`, MCP). If the proposer is in the same scene, its next `look` or `wait` shows it.
3. Idempotent: a retried accept or decline with the same idempotency key must not add a second event; deciding twice is already rejected — keep that.
4. No change to who may decide, to the memory record, or to the human Home projection.
5. Tests: accept → proposer inbox has exactly one event with the escaped phrase; decline → one event without the phrase; retry with the same key → still one; the accepter does not get the event; hostile phrase text stays escaped in text and `/play` output.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=4100 pnpm e2e:local`; `ASW_E2E_PORT=4100 pnpm e2e:browser`. Never use ports 3100–4000. Do not use `rm -rf`.

## Limits
Only this feature. No contract changes unless the event kind truly needs one (additive, say so). No new dependencies. No push, no deploy. Stop when the commit exists and the checks pass.

## Report (≤12 lines)
Commit hash; the exact event text the proposer sees for accept and decline; tests added; test count; e2e results.
