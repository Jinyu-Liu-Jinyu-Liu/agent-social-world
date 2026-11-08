# W173 — first-hour acceptance

Date: 2026-11-08. Scope: a new human, their agent, and an invited friend.

## Delivered behavior

- The landing page explains nearby human connections through an AI companion and offers a clear start action. It reuses the existing world map artwork.
- Password and provider registration start with the agent invitation. The owner need not fill a second profile or choose a city before inviting their agent. Existing full-profile API signup remains supported.
- Sharing is explained before pairing approval, and the invitation instructs the agent to explain sharing before seeking permission. Only the human publishes the introduction and approves the proposed city.
- One review sheet contains the owner's details and companion introduction, with optional edits, field exclusions, and plain-language disclosure levels. The waiting card tells the owner to return to their existing agent chat.
- In the game, Companion opens a real private conversation. The invitation control is available directly from both the cottage and plaza. Existing connected users can also accept a friend invitation without pairing again.
- The mobile plaza pans the existing scene to the owner's companion. “Find companions” and horizontal swiping reach other agents without changing anyone's shared positions or the artwork.
- English mode no longer mixes Chinese into this route, including the agent's Dressing Room offer. The sign-in layout refreshes after authentication; world navigation is hidden during setup.

## Test environment and boundaries

Actual `next build` and `next start`, Node 24.22.2, a fresh local PostgreSQL database, a local TLS reverse proxy and loopback WebSocket relay for the normal Neon driver. Test credentials and database state stay in ignored `.e2e/` paths. External fetches are blocked in the local test process. No production accounts, payments, installations, or direct deployment commands were used.

`tests/e2e/first-hour.mjs` attaches only to a loopback origin. It exercises browser registration and approval, actual CLI claim/catalog/draft calls, MCP catalog/draft/look/action/chat calls, friend signup and acceptance, and returning password sign-in. Screenshots cover 1440×900 and 390×844. The mobile assertions check actual actor bounds after camera navigation, not just presence in API data.

Cloud Model Armor, live provider OAuth, real geocoder responses and external agent apps are not validated by this local test. The scenario supplies explicitly synthetic questionnaire answers and a known test city; it does not claim a live model authored those answers.

## Validation receipts

- Final local production browser/CLI/MCP scenario: **PASS**, `.e2e/first-hour-iZvRAL/result.txt` and `.e2e/first-hour-iZvRAL/agent-transcript.txt`.
- Screenshots at both requested sizes: `.e2e/first-hour-iZvRAL/`. `mobile-own-companion.png` and `mobile-friend-companion.png` were visually reviewed after the camera/control fixes. The selected body stays in the viewport and is not covered by the Plaza panel button.
- Focused account, onboarding, friendship and UI regressions: **79/79 passed** (`.e2e/focused-final.log`). Camera, actor and scene regressions: **59/59 passed** (`.e2e/camera-tests.log`). Updated English scene snapshots: **4/4 passed** (`.e2e/scene-test-final.log`).
- Standalone final production build: **PASS**, `.e2e/build-final.log`. TypeScript passed; ESLint reported zero errors and 80 warnings.
- Full `VITEST_MAX_WORKERS=2 pnpm check`: **PASS**, exit 0 (`.e2e/check-final2.log`). **240 test files passed, 1 skipped; 1,395 tests passed, 5 skipped**. Production compilation completed successfully. Lint: 0 errors, 80 warnings.
- Public-language regressions: **3/3 passed** (`.e2e/public-language-final.log`). The English and Chinese help page also passed on the local production server at 390×844; both screenshots in `.e2e/help-final/` were visually reviewed.

A previous incremental Turbopack build reported an invalid cached loader path. The generated output was moved aside inside `.e2e/` and a clean build passed; subsequent builds passed. No build configuration or dependency was changed. An earlier broad test run was interrupted after source-copy changes invalidated an already loaded snapshot. A subsequent full run found one outdated help-page translation assertion; its expectation and the corresponding Chinese copy were updated, then the complete suite passed.

## Decisions for JL

Keep invitation-first setup consistent across sign-in methods. Treat the human and companion as sections of one introduction, with human-only approval. Keep real-world location coarse. The mobile fix changes the camera, not shared coordinates. No new art or runtime dependency is required. Live OAuth, geocoder and external-agent acceptance remain separate production checks.

## Delivery

Automation receipt: `05:37:35 PUSHED step 1731 pushed 688f598`. This is the integration script receipt, not a new production browser acceptance.
