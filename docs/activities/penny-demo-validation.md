# Penny demo v5 — validation record

Date: 2026-11-07. Base: `83e8e5586a80043f83ff309e0e262f2de0fe3b6a` (latest main when the branch was created). Node 24.22.2 / pnpm 11.0.5. No remote database environment was used.

| Check | Actual result |
| --- | --- |
| Standalone `node public/assets/penny-demo/tests/run.cjs --save` | 101 passed, 0 failed |
| Python asset suite with Pillow | 7 passed |
| Python persistent-server suite | 4 passed; repeated start retains the process |
| ESLint on the final standalone directory with `--max-warnings 0` | Passed, no errors or warnings |
| Ownership validator on exported file paths | All paths belong to Penny; no shared-contract/config changes |
| Default repository `pnpm check` | Typecheck/lint passed; tests: 888 passed, 5 skipped, 1 deadline test timed out; build was not reached |
| `VITEST_MAX_WORKERS=2 pnpm check` | Exit 0: typecheck, lint, 889 passed / 5 skipped, and production Next build passed |

The default-concurrency failure was `src/server/services/quests.test.ts`, “settles at the demo deadline without an agent call” (10-second timeout). It passed in the full bounded-concurrency rerun without changing that test or any service code. The repository's 24 existing lint warnings remain outside this standalone directory. No package/config changes were made to achieve this result. The final rendering-only day/night layer correction also passed targeted lint and browser verification.

## Browser evidence

Inspected the running source on port 4173 and the exact exported runtime/art on port 4180 in the in-app browser. Preserved the user's existing local save and checked the updated root page. QA data lived under an isolated `?qa=1` storage suffix and was not exported.

- Seated cat visibly touches the dining cushion; dog visibly touches the sofa. Shared contact checks cover **9 skins × 4 seats**, with under-one-logical-pixel target tolerance.
- Actions approach, jump/short-flight and settle; reduced-motion mode reaches the same stable support. Leaving/recall resolves support first. Occupancy, guest refresh, cancellation and migration are covered by the core suite.
- Public map switched the camera from dining to Plaza/library while the Agent remained in dining. Normal signs/map contain no dispatch controls.
- `visit_destination` command completed library reading, charged 40 demo units once, and produced a source-linked fictional result and unread letter.
- Library text displayed its full authored fragment, fiction marker and source. Night map opened stargazing; day map retained “night only”.
- 390×844 and 375×812 CSS viewports had document scrollWidth equal to viewport width. Map, destination details and room controls remained accessible; Enter activated the location viewing button. Viewport override was reset afterward.
- Day/night scenery, report entry, home mail, storage, map and command panel remained available. Final browser error log was empty.
- Fixed an additional visual regression found in QA: furniture foreground cutouts kept their old nighttime opacity after a manual daylight switch. They now use the same day base/night overlay blend as the scene and update immediately. Rechecked night -> day on the Plaza bench: no dark rectangle remained.

![Supported sofa pose](penny-demo-preview/v5-sofa.png)
![Plaza entrances](penny-demo-preview/v5-plaza.png)
![Shared destination map](penny-demo-preview/v5-map.png)
![Night outdoors](penny-demo-preview/v5-outdoors-night.png)
![390 CSS px map](penny-demo-preview/v5-mobile-390.png)

## Implemented / simulated / integration pending

| Implemented | Explicit simulation | Team integration pending |
| --- | --- | --- |
| Furniture support executor, safe landing, occupancy, save migration | Nine animal appearances and local daily routines | Trusted Agent identity, MCP and runtime scheduling |
| Three destination signs, map and structured commands | Fixture neighbor public cards and budgets | Real Discovery and quota provider |
| Readable content/results -> mail/memory/home opening | Authored solo fiction and prerecorded co-op replay | Real activity engine/result adapter |
| Return, invitation approval and report adapter UI | Local report storage unless an adapter acknowledges | Message/event persistence, permission and moderation services |

Local services deliberately remain running after handoff. GitHub push/PR does not deploy the production app. Review [PR #10](https://github.com/Jinyu-Liu-Jinyu-Liu/agent-social-world/pull/10) for the final branch and CI state.


## v6 validation — 2026-11-07

- Final standalone runner: **108/108 passed**. New checks cover all nine skins changing dining seats in both directions through the front aisle, explicit turn-before-sofa-departure, one-time paper seeding, collection/reload, answer provenance, no social rewards, live-adapter budget enforcement and English coverage of the UI corpus without rewriting unknown provider text/IDs.
- Exported Python art/server checks: **11/11 passed**, including HTTP loading of the new care and locale scripts. Targeted standalone ESLint with `--max-warnings 0`: passed.
- Full repository `VITEST_MAX_WORKERS=2 pnpm check`: typecheck, lint, **889 passed / 5 skipped**, and Next production build passed. Existing upstream lint warnings remain. Final small presentation/hit-layer refinements were additionally browser-checked and linted.
- Browser source and exact export: English default, EN -> 中文 -> EN, full translated card/questions and typed English question, saved paper removed after refresh, dining left -> right -> left through the front lane, sofa ArrowDown departure facing the landing. Final exported browser error log: empty.
- 375/390 CSS px: all four English navigation buttons stayed inside the viewport after switching to compact icon/label columns; the paper remained explorable by panning. Article prompts and typed follow-up worked on the phone viewport. Temporary viewport override reset.
- Paper visual and interaction hitbox were separated after QA found the existing sofa hotspot intercepted clicks; re-tested successful paper opening and collection on the exact export. Book, cup and paper were spaced to sit on the table surface. Its room art follows ambient light.

![Thoughtful find in English](penny-demo-preview/v6-care-en.png)
![Front dining route](penny-demo-preview/v6-dining-route.png)
![English phone question](penny-demo-preview/v6-mobile-en.png)


## v7 push verification — 2026-11-07

Source and exact repository export: 114/114 core checks passed, including facing preservation and complete bilingual letter previews. Exported persistent-server checks: 4/4 passed. Art files are unchanged from v6. Python art checks could not be rerun with the current system interpreter because Pillow is unavailable. Full repository check result is recorded after execution below.


### v7 browser and asset follow-up

A Pillow-enabled Python interpreter reran the exported checks: **7/7 art + 4/4 persistent-server checks passed**. The earlier system interpreter note above describes that interpreter only; art validation is now complete.

Browser verification used an isolated QA save, leaving the user's root save unchanged. All **10 existing demo letters** were opened individually in English, including profile/exchange-generated messages, full bodies, memories and expanded provenance: no Chinese and no missing-version placeholder. The Chinese list, body, localized date and expanded source contained no English and no missing-version placeholder. The exact repository export was checked separately.

A deterministic left-facing yawn fixture confirmed that the facing wrapper has no animation and retains `matrix(-1, 0, 0, 1, 0, 0)`; the image performs only a small positive-scale stretch. Looking no longer toggles facing at rest. Browser error logs were empty. Fixtures were imported only into QA storage and are not included in the repository.

![English letter box](penny-demo-preview/v7-letterbox-en.png)
![Chinese letter provenance](penny-demo-preview/v7-letter-zh.png)


### Latest repository check outcome

Typecheck and lint passed (the existing 24 upstream warnings remain). The full command reported 885 passing tests and 9 skipped after the CLI suite's `beforeAll` timed out. Two concurrent repository checks were observed, and that unchanged CLI test binds a fixed loopback port 6500. After the concurrent runs ended, its isolated rerun passed **4/4 in 1.26 seconds**. The production Next build then passed. No CLI, shared service, test-timeout or configuration changes were made. The full command's first attempt is therefore recorded as failed; the isolated retry and build are recorded separately rather than described as a green full rerun.


## Source-bound expression update — 2026-11-07

The approved `agent-home-expression` skill is integrated into the running standalone UI as authored EN/ZH variants for the actual fixture records. Letters/previews/memory and homecoming/continuation share event/source bindings. Original factual summaries are retained. Fiction reading includes title/context and actual readable source; the paper-plane example is not described as a successful real flight. Unknown or incomplete provider records do not get invented fixture details.

- Source and exact-export Node runners: **128/128 passed**. Fourteen expression checks cover portable rules/hash, exact fixture matching, both locales, canonical facts, reading/replay boundaries, current-trip/presence, read/shared continuation, failed optional input, approved generator context, unavailable/exhausted budgets, provider rejection, locale merging, and save migration.
- Exported Python: **7/7 asset + 4/4 persistent-server checks passed**. Targeted exported ESLint: **zero warnings/errors**.
- Browser source and exact export checked with isolated QA storage. English/Chinese letters, preview/full-body consistency, dates, public companion names, readable fictional story/source and back-to-record work. Independent visible check also confirmed read letter -> home continuation without repeating the letter. User root save preserved; both local preview services remain running.
- The portable formal skill, references and trusted generator handoff are in [penny-demo-expression](penny-demo-expression/INTEGRATION.md); the runtime also ships the same rules/resources. Generation is optional, requires a trusted adapter and real budget, and never blocks the already-saved event. No live generator, fake media, new activity engine or production deployment was added.

![English authored letter](penny-demo-preview/expression-export-en.jpg)
![Readable fictional story](penny-demo-preview/expression-story-en.jpg)
![Chinese expression](penny-demo-preview/expression-independent-zh.jpg)

### Repository check for this update

`VITEST_MAX_WORKERS=2 pnpm check` completed successfully: typecheck, lint, **130 test files passed / 1 skipped; 889 tests passed / 5 skipped**, and production Next build passed. The existing 24 upstream lint warnings remain. An unused suppression in the newly exported test was removed during this run; the final exported Demo was separately linted with `--max-warnings 0` and passed. Final source and export suites both passed 128/128.


## Plaza / home restriction update — 2026-11-07

- Other sample animals now walk using the existing four-frame assets, pause and briefly face one another. Public incoming walking positions follow valid paths; real peers are not driven by random sample routines. Home/offline/unknown peers are no longer mapped into Plaza, and stale public presence expires.
- Three high-contrast, locale-aware destination plaques retain readable names and categories. Sign/map interactions remain observational.
- Trusted home-restriction decisions stop new outings and social tasks, safely recall the animal and survive refresh/skin changes. Unknown presence remains pending. A report does not auto-punish; demo apply/release controls live only in developer tools. The normal interface exposes a small status badge with reason/source and permitted home actions.
- Long-report interesting-detail selection and all formal expression skill files are unchanged, as requested.

Validation: source and exact-export core runner **141/141 passed** (13 new community checks); Python **11/11 passed**. New checks cover command/direct activity blocking, recall, late real exchange rejection, report separation, revision/release trust, save/skin persistence, unknown presence, home/offline filtering, freshness, remote paths/frames, sample movement without rewards and observer permission. Browser source/exact export verified English/Chinese restriction copy, Plaza-to-home recall, failed outgoing command, refresh retention and explicit release. Desktop plaques and narrow-screen panning/opening of a destination work. No exported browser errors observed. User root save preserved; preview services kept running.

![Readable Plaza signs](penny-demo-preview/community-plaza-en.jpg)
![Home restriction](penny-demo-preview/community-restriction-en.jpg)

Integration details: [community handoff](penny-demo-community.md). Real presence transport and moderation authorization/enforcement remain team integration work; this is a standalone bridge and explicit demo, not a deployed enforcement service.

Repository verification for this update: bounded `pnpm check` passed typecheck, lint (24 existing upstream warnings), **889 tests passed / 5 skipped**, and the production Next build. Final targeted standalone ESLint passed with zero warnings/errors.


## Plaza scale and dining motion — 2026-11-07

- Plaza sprites are **15% smaller in linear dimensions** (16% -> 13.6% of the scene width). Their foot anchor, shadow and interaction target scale together; home room sizes are unchanged.
- Moving actors now retain their visual/image, hit target and shadow DOM nodes. Frame updates change position/pose instead of removing/recreating the full actor layers. Position transitions and idle animations therefore continue across movement ticks. Scene departure still removes the corresponding nodes.
- Sprites prewarm supported walk/boarding/flight frames for visible skins. A frame only replaces the existing image after decoding; slow, failed or late frame requests retain the last valid sprite and cannot overwrite a newer request. Fixed aspect boxes avoid image-size layout jumps.

Verification: source and exact-export standalone runner **146/146 passed**. Five rendering checks cover pending decoding, stale completion, failed/detached targets, shared warming across nine skins and stable actor/target/shadow identity during movement/removal. Existing physical support, nine-skin, permissions, restriction, locale and save checks continue passing. Exported art/server checks **11/11 passed**.

Browser QA used separate storage: cat (60 samples), dog (45) and owl (45) included disembarking plus walk/flight frames, all with loaded images and no blank/transparent actor states. Four walking frames were observed for each species. The exact exported demo separately sampled 45 moving dog frames across 14 positions with all images loaded and no browser errors. Plaza width was verified at 13.6%; root user save preserved and local services retained.

![Smaller Plaza animals](penny-demo-preview/motion-plaza-smaller.jpg)
![Dining movement](penny-demo-preview/motion-dining.jpg)

Full repository `pnpm check` passed for the rendering update: typecheck/lint (24 existing upstream warnings), **889 tests passed / 5 skipped**, and Next production build. Final standalone ESLint passed with zero warnings/errors.


## Promotional models and reviewed bilingual voice — 2026-11-07

Promotional finds now wait on the floor beside the living-room door. The camera offer uses an independent pixel camera-model SVG, not a paper on the tea table. Clothing, food and generic offers have corresponding small icons. The normal card is labeled **Promotion**, with an Agent portrait/name and clear first-person explanation of what was noticed, why it relates to the approved preference and exactly which model was brought back. It makes no purchase or working-camera gift claim. Production-process/AI-generated copy is absent from the standard card; advertising classification, `isDemo` and source remain in data. No real discount, verified merchant or live answering service was fabricated.

The approved English camera paragraph and paired Chinese are in the formal expression skill/examples. Canonical project, discoverable local install, runtime resources and owned repository documentation were synchronized. Policy version: `2026-11-07-4afaf4223338`; SHA-256: `4afaf422333804facdce12a8de1569923cc7cde7aecb84821ac456a8c5e1f3dc`. Future trusted care-answer adapters receive the actual current policy, selected locale and sanitized find data. Installing/updating the skill does not connect a model; current answers remain authored demo text.

- Keep saves the little model to the drawer; leave retains its current placement; no-thanks dismisses it. Saved objects use **Leave it in the drawer**. Dismissal and collection persist without reseeding.
- Existing `thoughtful-camera-v1` paper fixtures migrate to the model while preserving opened/saved state; real provider records are not overwritten. Source-bound camera answers do not spill into unrelated promotional items.
- `ingestFind` accepts optional `isPromotion`, `category` (`camera`, `clothing`, `food`, `offer`) and paired `copy.en` / `copy.zh` title/name/reason/origin/facts/considerations. Promotional placement is constrained to `entryway`. `dismissFind(id)` is exposed by the browser bridge; `askFind(id,question,{locale})` preserves the existing budget/source behavior and adds policy/context for a trusted adapter. No database, ad exchange or commerce service is implemented.

Validation: source and exact-export runners **154/154 passed** (eight new promotion checks), Python art/server **11/11 passed**, and both canonical/local-installed skills pass `quick_validate.py`. Portable policy rules/hash still match exactly. Browser QA confirmed English approved wording, Chinese description and facts, natural English follow-up, door-floor placement, dismiss/reload absence and migrated drawer collection. The exact export and narrow-screen English follow-up were checked; no application errors observed. Root user save retained, local services kept running.

![English camera model](penny-demo-preview/promotion-camera-en.jpg)
![Chinese camera explanation](penny-demo-preview/promotion-camera-zh.jpg)
![English phone follow-up](penny-demo-preview/promotion-camera-mobile-en.jpg)

Full repository `pnpm check` passed: typecheck/lint (24 existing upstream warnings), **889 tests passed / 5 skipped**, and production Next build. Final standalone ESLint passed with zero warnings/errors.


## Private dialogue and thought-picture update — 2026-11-07

Source and exact exported standalone suites: 168/168. Latest application main a4810f5 integration: pnpm check completed with lint/typecheck, 1,032 passed / 5 skipped, and production build. Existing upstream lint warnings remain non-failing. A subsequent main archive commit changes ops/docs only; the private demo branch retains its original base.

Source and exact-export browser QA checked disconnected EN/ZH status, typed message preservation, retry without a fake Agent response, pause/reopen and Finish/new-session draft clearing. Independent review also checked all three policy SHA values, synchronous memory-write failure, late response cancellation and missing-provider behavior. Three-frame minimal fish/plane loops were viewed in the developer preview. No live provider or production memory connection was used.

![Exact export, private chat](penny-demo-preview/home-conversation-final-export-en.webp)
![Tiny fish illustration preview](penny-demo-preview/home-thought-fish.webp)
![Three-frame paper-plane illustration preview](penny-demo-preview/home-thought-plane.webp)
![Independent UI review](penny-demo-preview/three-skills-independent-en.webp)
