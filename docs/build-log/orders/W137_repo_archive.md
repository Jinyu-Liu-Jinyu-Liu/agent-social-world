# W137 — Automatic, sanitized sync of what we built outside the repo into the repo

JL: 「我们做的东西都别忘了放到代码仓库里面」 and 「就是是自动同步进去」: the sync must be automatic and re-runnable, not a one-off copy. Many artifacts live only in `~/Downloads/asw-ops/` (not a git repo). Copy a curated, sanitized set into the product repo on your branch `w137-ops-archive` (your worktree, from `origin/main`). You may read anything under `~/Downloads/asw-ops/`; write only inside your worktree.

Build `tools/agent-ops/sync-ops-archive.mjs` (Node stdlib only), CLI: `node tools/agent-ops/sync-ops-archive.mjs --ops-dir <asw-ops dir> --repo <repo worktree>`. It performs the copy and sanitization below, is idempotent (same input → no diff), deletes destination files whose source disappeared, prints a one-line summary, and exits non-zero without writing if a high-risk pattern survives redaction (connection strings, private keys, live keys, JWTs). Add a test for the redaction and the fail-closed rule. The coordinator's push script will run it on every production push, so keep it fast (<5 s). Run it once to populate the repo.

Copy (source → destination):
1. `asw-ops/dashboard/` → `tools/ops-dashboard/`: server.mjs, index.html, checklist-core.mjs, checklist.mjs, all tests, README.md, launch.sh. Exclude logs and `checklist-original.md`. Replace `config.json` with `config.example.json` that resolves paths from an ops directory given by `--ops-dir` or an env var (no absolute `/Users/...` paths). Keep it Node stdlib only. Short README in Chinese and English.
2. `asw-ops/MASTER_CHECKLIST_2026-11-07.md` → `docs/project/MASTER_CHECKLIST.md`; `asw-ops/dashboard/checklist.json` → `docs/project/checklist.json` (snapshots).
3. `asw-ops/handoff/*.md` → `docs/team/`.
4. `asw-ops/reports/*.md` → `docs/reports/`.
5. `asw-ops/{codex_order,codex_resume,secretary,prod_verify,armor_watch,fanout_round1}.sh` → `tools/agent-ops/`, absolute home paths replaced by `$HOME` or env vars, plus `tools/agent-ops/README.md`: Claude plans and verifies; Codex workers implement in git worktrees; one integrator merges tested steps; the coordinator pushes only tested hashes, then verifies production health and the prod smoke.
6. `asw-ops/orders/*.md` → `docs/build-log/orders/`, plus `docs/build-log/README.md` with a one-line index per order (W number and first heading). `asw-ops/CURRENT_STATE.md` → `docs/build-log/CURRENT_STATE.md`.
7. Activity traces: `asw-ops/dev-trace/*.md` and `asw-ops/evidence/agent-activity-records-2026-11-07.md` → `docs/traces/`. NEVER copy `evidence/account-export-*.json` or any other file from `evidence/`.

Sanitize everything you copy (mandatory):
- Redact secrets, tokens, API keys, passwords, connection strings, private keys, OAuth client secrets, signing keys, cookie values, pairing codes, invitation codes, personal email addresses and phone numbers. Replace `~` with `~`.
[REDACTED]
- Write `docs/build-log/REDACTIONS.md` with counts by type only, never values.

Then `pnpm -s check`. If lint or typecheck pick up `tools/` or `docs/`, make the code pass; do not add dependencies or change config without saying so. Commit on your branch. Report ≤5 lines: head hash, file counts per folder, redaction counts, check result.
