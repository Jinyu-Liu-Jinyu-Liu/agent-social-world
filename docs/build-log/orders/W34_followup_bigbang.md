JL: 「现在就开始整合…已经做好的全部都上线，我们先看一下效果」. Change of plan: no more one-branch-per-step queue. You were stopped on purpose during step 39 (your compat merge `83cd680` stays).

1. `git fetch origin` and `git merge origin/main` (NOT local `main`: local `main` is stale; production is `origin/main`).
2. Merge in this order, resolving conflicts yourself. The game shell decides layout: every feature must stay reachable inside it.
   - `w122-game-shell` at `620581f` (new game UI: scene-first screens, floating HUD, panels, world map, map navigation, toasts, no outer tab bars)
   - `w119-penny-pets` at `cb05448` (server-backed pet looks, sleep state, inactive-agent filtering, sprites in arcade and spectator; migration 0020)
   - `w124-inventory-wardrobe` at `9b92555` (items, drops, crafting, consented gifts, full-frame wardrobe overlays)
   - `w125-missing-systems` at `4277db0` (guide, daily rewards, collection book, place badges, opt-in leaderboards, world stats)
   - `w127-real-world` at `fa31565` (weather, local time, seasons)
   - `w129-souvenirs` at `29431ee` (souvenir renderers)
   - `w136-copy-zh` at its current head (optional Chinese copy fields)
   Migrations: one forward-only sequence; renumber with the repo's rule; prove fresh and forward migrations once at the end.
3. Fast gate before production: `pnpm -s typecheck`, `pnpm -s lint`, `pnpm -s build`, `ASW_E2E_PORT=3900 pnpm e2e:local`, `pnpm e2e:browser`. When it passes, append `STEP 45 OK <hash> big-bang: <short list>` to the integration log; the coordinator pushes it to production right away.
4. Then run the unit suite on the Windows laptop: `~/Downloads/asw-ops/wincheck.sh $(pwd) --label bigbang` (if it refuses or fails to start, run `pnpm exec vitest run --maxWorkers=4` locally). Fix real failures on top and append `STEP 46 OK <hash> …`; list load-only timeouts separately.
Report ≤6 lines.
