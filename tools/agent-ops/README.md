# Agent operations

Claude plans and verifies; Codex workers implement in git worktrees; one integrator merges tested steps. The coordinator pushes only tested hashes, then verifies production health and the production smoke test.

Run `node tools/agent-ops/sync-ops-archive.mjs --ops-dir "$ASW_OPS_DIR" --repo .` to refresh the sanitized archive. The sync removes previously managed files whose sources disappear. Review changes before committing.
