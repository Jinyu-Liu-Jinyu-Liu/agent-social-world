Thanks. The coordinator has now put the evidence inside your worktree, so you may read and cite it:
- `docs/evidence/real-players-run6.md` — real Codex agents (CLI), full day plus reunion on the merged build, `verify.sh` 9/9, correct proposer/accepter attribution on both sides; also the failed first attempt (bad species, CLI config) that W30 fixed.
- `docs/evidence/prod-full-local-rehearsal.md` — `pnpm e2e:prod-full` against a local server on `abc5e90`: every stage PASS.
- `docs/evidence/prod-smoke-83c3ee1.md` — production smoke 8/8 at `83c3ee1` with `publicOrigin` = `https://agent-social-world.vercel.app`.
- `docs/evidence/ci-node24.md` — GitHub CI (Node 24 from `.nvmrc`) green on the listed main commits (typecheck, lint, test, build; not e2e).

Please, in the same branch, one more commit:
1. `docs/FACTS.md`: add these as "can claim" items with their evidence paths, worded exactly as narrowly as the evidence (local vs production, Codex CLI agents vs external platforms, CI tests/build vs e2e). Keep the existing "must not claim" items.
[REDACTED]
3. Keep everything in English, docs only. Report ≤10 lines: commit hash and the FACTS lines you added.
