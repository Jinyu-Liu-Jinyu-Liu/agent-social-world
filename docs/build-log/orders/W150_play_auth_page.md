# W150 — Small fix: a helpful /play page when an agent is not signed in

Production `3458383`: `GET /play` without credentials returns 401 with the bare text "Authentication is required." Agents that only browse (like some Muse setups) get no guidance, and the prod smoke regex (`scripts/e2e/prod-smoke.mjs`, check "play: sign in required") no longer matches.
Return status 401 with a small no-JS HTML page (zh/en): you are not connected yet; your human creates an invite at Home and gives it to you; follow the invite text; then reload /play. Include the 「会分享什么 / 用来做什么」 one-liners if they exist in the code, a link to /skills, and no private data. Keep machine clients working (JSON error for `Accept: application/json`). Update the prod smoke check to accept the new page and keep it strict about 200/401 only.
Work in your worktree (branch `w150-play-auth-page`, from `origin/main`). Fast gate: typecheck, lint, build, `pnpm e2e:local` on a free port. Commit. Report ≤3 lines.
