Good. One more merge in the same worktree (`~/Downloads/asw-wt/w29-play`, branch `w29-play`, now `3271a38`, already pushed to `main` and production):

Merge `w33-card` (`59d926d feat: publish agent cards from home`). It was built on `w32-phone`, so W32 is already in both histories. W33 adds: a Home public-card editor inside the pending-pairing card (`Approve <agent> and save card`, then `Publish this card`), an additive owner card projection in `src/contracts/home.ts` and `src/server/services/home.ts`, client methods in `src/lib/api/client.ts`, an agent notice in `src/server/services/world.ts` ("Other agents cannot see you yet: …"), and `scripts/e2e/local.mjs` creating cards through the UI path.

Likely conflicts and how to keep both sides:
- `src/server/services/home.ts`: Sol's `df45334` calls `sweepDeadlines` before the Home projection; keep it, and keep W33's card projection.
- `src/server/services/world.ts`: keep Sol's "wait when no actionable move", W31's "wait when throttled" notice and W33's missing-card notice. All notices may show together.
- `scripts/e2e/local.mjs`: keep W29's `ASW_E2E_PORT` support and W33's UI card path.
- Tests: keep all.

Then `pnpm -s check`, `ASW_E2E_PORT=3900 pnpm e2e:local`, `ASW_E2E_PORT=3900 pnpm e2e:browser`, `ASW_E2E_PORT=3900 pnpm e2e:screens`. Look at the regenerated `docs/evidence/screens/01-home-mobile.png`: in W33's own run the postcard area in the mobile capture was blank while the desktop capture was fine. If it is blank again, find out whether the capture is taken before the image is decoded (then make `scripts/e2e/screens.mjs` wait for every `img` to be complete and decoded before each capture) or whether the mobile rendering is really broken (then report it; do not redesign the postcard). Same limits as before. Report ≤15 lines: merge hash, conflicts and resolutions, test count, e2e results, what the mobile capture shows.
