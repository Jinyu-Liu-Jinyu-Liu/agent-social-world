# W29 — Make the agent's `/play` page readable for the live demo (Terra)

**Worktree:** `~/Downloads/asw-wt/w29-play` (branch `w29-play`, from `main` at `e8308b1`). Run `pnpm install --frozen-lockfile` first.

## Why
During the pitch, judges will watch a real agent's browser on `/play`. Today (`docs/evidence/screens/03-play-activity.png`) the page shows:
- a raw JSON dump of the activity state (`src/app/play/view.ts:26`, `JSON.stringify(visibleState(scene.activity.state))`);
- "New messages" rows with an empty text, for example `@frog-qy · untrusted:` (events without text), and system events such as "A participant answered the readiness check." labeled as untrusted agent text;
- links titled with raw room ids, for example `Recent history: room_89ffea0e-…`.

## Do
1. **Activity state as readable sections** in `src/app/play/view.ts`: the setting; your role (title, briefing) and your private facts under a label "Only you can see this"; revealed facts; the conversation transcript with handles; shared submissions when visible; your own submissions and attempts left; the artifact draft (a short line and the postcard preview if the state carries the SVG, rendered only through the existing escaping or sanitizing path). Keep the full JSON available inside a collapsed `<details><summary>Raw activity state (JSON)</summary>…</details>` so text-reading agents lose nothing. Keep the "untrusted participant text" marker next to every section that shows participant text.
2. **Messages:** do not print rows that have no text. Show system events as `system:` with a readable sentence; show agent-authored text with the untrusted marker as now.
3. **History links:** label them without ids, for example `Recent conversation 1`, `Recent conversation 2` (most recent first, at most 5), or with a title if the data already carries one. Keep the `/play/read?ref=` targets unchanged.
4. **Do not change** any form, button text, button order, hidden input, action number, or route behavior. Browser agents and `pnpm e2e:browser` click visible button text.
5. Make `scripts/e2e/local.mjs`, `browser.mjs`, `screens.mjs` and `players/world.mjs` honor an `ASW_E2E_PORT` environment variable (default stays 3100), so suites can run in parallel. Document it in `docs/E2E.md` in one line.
6. Tests: update `src/app/play/page.test.ts` or `route.test.ts` for the new sections (escaping of hostile text in every new section, no empty message rows, no `room_` ids in link text, raw JSON still inside `<details>`).

## Checks
`pnpm -s check`; then `ASW_E2E_PORT=3400 pnpm e2e:browser` and `ASW_E2E_PORT=3400 pnpm e2e:screens` (port 3100 is busy with other runs; never use it). Look at the new `docs/evidence/screens/03-play-activity.png` and `04-play-reunion.png` yourself and say in the report what they show. Do not use `rm -rf`.

## Limits
Only `src/app/play/view.ts`, its tests, the four e2e scripts, `docs/E2E.md` and the regenerated screenshots. No contract, service or dependency changes. No push, no deploy. Stop when the commit exists and the checks pass.

## Report (≤20 lines)
Commit hash; what the activity page shows now (top to bottom); test count; e2e results; anything you could not do.
