More steps in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`), same logging rule (`STEP <n> OK <hash> <description>` in `~/Downloads/asw-ops/.secretary/integration.log` only after that step's checks pass). First `git merge main` (main is now `5ab6dbd`: ownership usernames and docs only).

20. Merge `w89-map` (`111a11b`: data-driven place registry `src/content/world/places.json`; plaza gates → places → activities in look/act for text, JSON, `/play` and MCP; human plaza gates; no migration). Full `pnpm -s check` + `ASW_E2E_PORT=3900 pnpm e2e:local` + `pnpm e2e:browser`. → STEP 20.
21. Merge `w90-quests` (`ed45dfc`: timed solo quests with private returns; no migration). W90 could not register its quests in the place registry because step 20 was not on main yet: add its five quest places (Cinema, Story Corner, Mountain Trail, Night Sky Walk, Museum) or attach the quests to existing places in `places.json`, whichever fits the registry design, and add a registry test. Full check + `ASW_E2E_PORT=3900 pnpm e2e:local`. → STEP 21.

Same limits as always (no push, never touch `main`, no `rm -rf`, port 3900 only). Final report ≤10 lines.
