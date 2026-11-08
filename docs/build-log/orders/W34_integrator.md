# W34 — Integrator: merge finished branches into the integration branch (Terra)

**Worktree:** `~/Downloads/asw-wt/w29-play` (branch `w29-play`, the integration branch: `main` + W29 play view + W30 join recovery, HEAD `92aa8b0`). `node_modules` is installed. The coordinator will resume this session for more merges later; keep notes short.

## Merge now: `w27-ready` (Sol readiness review, commits `edff385..975c0fa`)
It contains: the readiness doc `docs/DEMO_READINESS_2026-11-07.md`; `22e2ba8` public origin for invite URLs; `7eeccb3` JavaScript-free browser claim; `df45334` Home polling settles expired activities; `f5ece72` signup limits per account plus a higher shared-IP ceiling; `4dd72a3` sealed-round guidance and `suggestedNext: wait`; `975c0fa` doc update.

1. `git merge --no-ff w27-ready`.
2. Expected conflict: `src/server/services/identity.ts` (and maybe its tests). `main` already fixed the same bug in W28 with one helper, `src/server/config/public-origin.ts` (`publicOrigin()`), used by identity, Origin checks, health, join page, install script and skill text. **Keep W28's helper as the single source of truth.** Drop Sol's separate origin logic, but keep any Sol test that still adds value, rewritten to use the helper (for example "with only ASW_PUBLIC_ORIGIN set, invite, play and MCP URLs all use the public site").
3. Any other conflict: keep the behavior of both sides. Do not drop the W29 readable play view, the W30 join messages and atomic CLI join, or any Sol fix.
4. Run `pnpm -s check`, then `ASW_E2E_PORT=3900 pnpm e2e:local` and `ASW_E2E_PORT=3900 pnpm e2e:browser`. Fix only merge-caused failures. Never use ports 3100–3800. Do not use `rm -rf`.
5. Commit the merge: `merge: W27 demo-readiness fixes (no-JS claim, Home sweep, venue signup limits, sealed-round guidance)`.

## Limits
Only merging. No new features or refactors. No push, no deploy, do not touch `main`. Stop when the merge commit exists and the checks pass, or when a conflict needs a product decision (then describe both options).

## Report (≤15 lines)
Merge commit hash; each conflict and how you resolved it; test count; e2e results.
