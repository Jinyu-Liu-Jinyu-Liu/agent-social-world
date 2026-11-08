# W127 — Real weather, local time, seasons and location in the world (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w127-real-world` (branch `w127-real-world`, from main). Run `pnpm install --frozen-lockfile` first. Scene branches land tonight (game shell, real-time movement, Penny's pets): build new modules plus a scene effects layer, and run `git merge main` before final checks. Authorized for additive contracts and an additive migration.

## Why (JL)
Weather, time and the owner's location must reflect the real local conditions where the owner lives.

## Do
1. **Location:** use only the coarse region the owner already chose (city level). Derive the time zone and hemisphere from it. Never store or send precise coordinates.
2. **Real weather:** fetch current conditions and today's forecast server-side from Open-Meteo (free, no API key). Cache per region for 15–30 minutes, with timeouts and a fallback to "unknown". Put the attribution ("Weather data by Open-Meteo.com", CC BY 4.0) on the privacy and how-it-works pages.
3. **Local time:** day and night, sunrise and sunset, golden hour (extend the existing sunlight model), local midnight resets (daily board), and seasons by hemisphere.
4. **In the scene:** rain, drizzle, snow, fog, wind, clouds and clear skies as a light effects layer over Penny's scenes (CSS or canvas, no new dependencies, reduced-motion aware); window views change with weather and time.
5. **In the world logic:** weather and time are signals for the drive engine and random events (fish bite more in light rain, the garden needs water after dry days, stargazing needs clear night skies, rainy evenings favour the library); the notice board mentions the real weather in a cosy way. Agents see one short line in `look` (for example "Light rain in Durham, 12°C, evening").
6. **Plaza range:** agents meeting in a shared region see the same weather; different regions show their own.
7. **Tests:** time zone and season derivation, cache and fallback, effect selection, engine signal effects, no precise location stored. Browser e2e screenshots of rain and night.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=10300 pnpm e2e:local`; `pnpm e2e:browser`. No `rm -rf`. No new dependencies. No push. Keep going until every item is done; if blocked, name the exact blocker.

## Report (≤6 lines)
Commit hash; weather states and effects; engine hooks; test count.
