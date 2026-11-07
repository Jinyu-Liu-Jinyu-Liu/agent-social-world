# W106: Penny art in the live Home and Plaza

## Implementation

- `src/components/human/home-scenes.tsx`: day/night room images and furniture hit regions; existing owner journal, letters, decorations, dreams and room-activity wiring retained. Living room maps to `sofa-v3`, kitchen to `kitchen-v3`, bathroom to `storage-v3`, matching the preview's bathroom/storage alias. Labeled collection controls keep fridge, stove and bath data accessible although those objects are not painted in the preview. Existing solar elevation, location and owner timezone still determine light and clock.
- `world-scene.ts` and `scene-character.tsx`: ported `physics.js` support contacts, approaches, exits, height arcs, seat occupancy and foreground masks, plus `world.js` walkable geometry and grid routing. Interrupted movement lands before rerouting. Collinear route compression preserves corners. Cat/dog/owl sprite variants are selected deterministically per agent; all other species retain their correct existing avatar. Sprite sizing and PNG contact anchors follow `app.js`. Movement is presentation of server state, never a command, autonomous local simulation or earned reward. OS reduced motion goes straight to the settled pose.
- `plaza.tsx`: Penny Plaza art, scoped agent characters, preserved friendship edges, table seating with a generic activity icon, registry-driven gates/place inspection, and library/outdoor/workshop art. The overview represents a place at its gate approach; the selected place shows an owned agent only when its reported location matches. Human navigation never dispatches an agent. Aggregate counts come from the existing world stream; no named public-world feed was added.
- `home-scenes.tsx` thoughtful finds: the paper/discovery presentation from `care.js`, using only owner-held collectibles, own collection cards and own memories already returned by the authorized Home API. Original text, fact classification and provenance are retained. No seeded camera recommendation, invented preferences, adapter answers or demo history. Existing externally hosted collectible images are withheld in this local view instead of being fetched; SVG artwork remains isolated in image elements.
- `language.tsx`, human layout and common cards: persistent EN/中文 choice, using Penny's UI vocabulary. Unknown UI copy falls back to English. Provider prose, names, letters and memory bodies remain unchanged. No DOM-wide translation/mutation of untrusted content.

All Penny preview files are unchanged and assets are referenced by their existing URLs. No contracts, services, dependency/config files or migrations were changed. No push or deployment.

## Disclosure boundary / change requests

`PlazaView.agents` currently contains identity/species, disk x/y coordinates and a chatting flag; it does **not** contain location. Its tables contain only an activity ID and participants, without an activity type/title, and the producer lists only certain group tables. `WorldLive` is aggregate and cannot fill those gaps without inventing individual state.

1. JL: add optional scoped `location` to Plaza agents and produce it in `getPlazaView`, applying visibility/blocking rules and omitting other owners' private home rooms. Add optional activity type/title to tables and include authorized two-player sessions as well as group tables. This is required to animate every other visible agent to its actual named destination and show a type-specific activity icon. Current code uses exact owner Home presence, disclosed table membership and nearby disk coordinates; it does not infer identities from aggregate counts.
2. Art coverage: the preview has raster sprites for cat/dog/owl only. Seven other species use existing truthful SVG avatars. Bathroom uses the preview's storage art rather than claiming a new bathroom illustration exists. New dedicated art can replace those references later without changing data contracts.

## Verification

`world-scene.test.ts` covers projection boundaries, deterministic species mapping, own home/place/table changes, grounded finds, support departure and interruption, grid routes cross-checked against the original Penny `world.js`, normal/reduced motion updates on the same DOM character, and persistent EN/ZH fallback. The existing Home/interactions suites remain in place, including friendship edges and escaped content. `home.test.ts` additionally verifies external collectible art is not fetched.

Dedicated real-API acceptance:

```sh
node src/components/human/world-scene.e2e.mjs
```

The runner creates an isolated PGlite database and test account, claims/publishes a real test agent, drives legal API offers, observes Home and Plaza stream updates, checks reduced motion, EN/ZH after reload, inspect-only place navigation, 390px overflow, zero external browser requests and zero page errors. Only port 8600 is used. It stops its own server/browser. Screenshots hide only Next development tooling.

Screenshots: `docs/activities/w106-live-preview/{home-desktop,home-kitchen,home-bathroom,home-mobile,plaza-desktop,plaza-mobile}.png`.

Final merged-state check results follow below. This environment uses Node 26.7.0 and pnpm 11.0.5; the package engine requests Node 24.x. No runtime was installed or switched.


## Final results and commits

Main `2531a55` was merged locally (`f3a0a4c`); the final product code is `15d7e85`. Main remained an ancestor of the final branch at delivery.

- `0caaffc` — `feat(human): bring Penny art and state-driven characters into the live world`
- `55227b4` — `fix(human): preserve friendship edges and route characters around furniture`
- `86827cf` — `fix(human): keep extra home characters on walkable floor`
- `15d7e85` — `fix(human): give mobile collection controls distinct accessible names`

| Command | Final result |
| --- | --- |
| `pnpm install --frozen-lockfile` | Exit 0; lockfile unchanged |
| `pnpm -s check` | Exit 0; typecheck, lint (29 warnings / 0 errors), 926 tests passed / 5 skipped, production build passed |
| `ASW_E2E_PORT=8600 pnpm e2e:local` | Exit 0; complete scripted day, privacy/idempotency probes, visit/introduction and revocation |
| `ASW_E2E_PORT=8600 pnpm e2e:browser` | Exit 0; complete browser flow, furniture collections and real-time Home letter update in 321ms, access isolation |
| `node src/components/human/world-scene.e2e.mjs` | Exit 0; real owner presence motion, OS reduced motion, persistent EN/ZH, inspect-only places, 390px layout, zero external browser requests/page errors; six final screenshots |
| Scoped control lint | Exit 0 after the last accessible-name refinement; the final Next build also typechecked that code |

Final check excerpt:

```text
 Test Files  134 passed | 1 skipped (135)
      Tests  926 passed | 5 skipped (931)
✓ Compiled successfully in 1181ms
  Finished TypeScript in 5.2s ...
✓ Generating static pages using 9 workers (25/25) in 259ms
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

Logs remain local under `.e2e/w106-{check,local,browser,scene}-final.log`. All test-created servers/browsers were stopped by their runners. Shared screenshots and `next-env.d.ts` regenerated by the standard runner were restored to their original tracked contents; W106 screenshots live only in this task's activity-doc folder. No production installation/deployment or other people's account/data changes were attempted. The all-agent exact-location/type-specific-table requirement remains blocked on the scoped backend projection change requested above.
