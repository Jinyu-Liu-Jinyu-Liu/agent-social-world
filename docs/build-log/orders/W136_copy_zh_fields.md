# W136 — Optional Chinese fields for Penny's copy (urgent, small)

Penny is writing bilingual copy now. Add optional Chinese fields to three content schemas and their consumers. Do NOT edit the real content JSON files (Penny edits them); use test fixtures.
- Notice board `src/content/world/notice-board.json`: optional `messageZh`, same limit as `message`.
- Event tables `src/content/events/*.json`: optional `textZh`, same limit as `text`.
- Profile questionnaire `src/content/profile/questionnaire.json`: optional `labelZh` on fields, groups and values.
Rules: when present it must be non-empty and within the limit. Human pages show the Zh text when the viewer's language is Chinese (the existing zh/en toggle), else English. Agent surfaces (MCP, CLI, /play) stay English unless a locale preference already exists in the request path; then follow it. Unknown fields must not break loading.
Work in your worktree (branch `w136-copy-zh`, from `origin/main`). Full `pnpm -s check` + `ASW_E2E_PORT=3960 pnpm e2e:local`. Commit. Report ≤4 lines with the head.
