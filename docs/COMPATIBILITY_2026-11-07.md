# Compatibility review — 2026-11-07

Local, synthetic PGlite data on macOS; Node 26.7.0 was used despite the repository requiring Node 24. Browser binaries are the bundled Playwright builds, not branded Safari, Chrome, or a real mobile device. All scripted e2e app servers used port 9800; see the later integration update for unit-test listeners. Results do not establish production deployment or real platform compatibility.

## Later integration update — 2026-11-08

A later `origin/main` merge added real-time movement, city selection, and Home messages, group chat and calls. Conflicts were combined with this branch's localization, responsive layout and room/panel state changes. The city picker and its validation now have Chinese labels; the new panel names are localized. The post-merge targeted run passed 72 tests and type checking. The earlier full three-engine matrix below predates this later integration and does **not** establish the current state. The Chromium screenshot directory was partially overwritten by a post-merge attempt; do not interpret its older and newer files as one passing run. Consult each metrics file and its timestamps.

Post-merge browser attempts used `ASW_WEATHER_OFFLINE=1`, `ASW_E2E_PORT=9800`, the appropriate engine and `ASW_COMPAT=1`. Chromium initially timed out loading Plaza at 768×1024, another attempt timed out in the rain-scene check, and a third recorded a browser SyntaxError and did not initialize Home. Firefox and WebKit reached the second browser agent's claim but did not receive its pairing receipt. An instrumented WebKit retry confirmed its `/join/claim` request received no response within 60 seconds. The earlier kitchen checks passed in these attempts, but the full current three-engine matrix and the intermittent loading cause remain unresolved. See `.e2e/w121-latest-chromium-offline.log`, `.e2e/w121-latest-chromium-offline-retry.log`, `.e2e/w121-latest-chromium-offline-third.log`, `.e2e/w121-latest-firefox-offline.log`, `.e2e/w121-latest-webkit-offline.log`, and `.e2e/w121-latest-webkit-diagnostic.log`.

The required full `pnpm -s check` was started before the unit-test port behavior was noticed. `cli/asw.test.ts` defaults to port 3900 (its setup did not succeed in the later run), and `src/server/auth/flow.test.ts` and `src/server/db/request-locks.test.ts` request ephemeral ports. The earlier full run included those ephemeral-port tests; this exceeded the work order's single-port restriction. The later check was interrupted once this was discovered. A constrained follow-up excluded those three files and passed 1,188 tests (five skipped) across 185 passing files on merge `2296370`; this is not a full `pnpm check` (`.e2e/w121-latest-no-extra-ports-tests.log`). The interface inventory failure observed before that merge was addressed by upstream and passed in the constrained run. Production build passed (`.e2e/w121-final-build.log`). Change request: allow these test servers to use the designated port sequentially or use in-process mocks, so the complete check can honor the port restriction.

The first post-merge browser start did not set the new upstream weather-offline flag; the application may have attempted to reach its weather provider before that test was stopped. Subsequent runs set the offline flag. City search was not exercised against the external geocoder. The offline local flow on merge `9b57806` passed 70 checkpoints for each of HTTP, CLI, MCP and no-JS `/play` (`.e2e/w121-latest-local.log`); the later `2296370` merge updated tests and documentation. The earlier full three-engine passes were on the preceding integration, so the later state requires browser revalidation. Linux remains untested because the existing Docker client could not connect to a daemon.

## Second pass: scene-first shell

The second pass used the merged scene-first shell, synthetic local PGlite data, port 9800 and the Playwright builds on macOS. Screenshots and per-page metrics are in `.e2e/compat-shell/<engine>/` (ignored by Git). Each full matrix captures 72 images: 15 Home, public and place views, one spectator table, and two chat views per size. Arcade is a place preview; the browser flow separately checks the spectator replay. Counts and checks below are automated measurements, not physical-device or comprehensive accessibility certification.

| Engine | 375×812 | 768×1024 | 1280×800 | 1920×1080 | Full flow |
| --- | --- | --- | --- | --- | --- |
| Chromium | 18 captures, pass | 18, pass | 18, pass | 18, pass | Passed on retry before the final motion-preference change |
| Firefox | 18 captures, pass | 18, pass | 18, pass | 18, pass | Passed before the final motion-preference change |
| WebKit | 18 captures, pass | 18, pass | 18, pass | 18, pass | Passed after the motion-preference change, on retry |

Every Home viewport includes three rooms, five real Kitchen→Living Room cycles, door/rail overlap and clipping checks, Map focus restoration, EN/ZH questionnaire, Plaza, Library, Arcade preview, Activity Room, settings, age gate, Chinese privacy and how-it-works pages. The matrix also captures a spectator table and human and agent chat. It checks visible image dimensions, document width, visible select targets and sampled shell text contrast, and records a heuristic for accessible labels and small individual controls. Across the 216 records no document overflow, missing visible image, select under 44×44 or heuristic unlabeled control was recorded. Sampled shell contrast was at least 6.65:1 against worst-case black or white behind the translucent color. Some captures count up to 12 individual controls under 44×44; enclosing labels were not measured. Contrast of all content over art, keyboard order in every panel, touch behavior and actual device layouts remain unverified.

The phone navigation rail overlapped the Kitchen door and the tablet stage could clip the rail; both layouts were adjusted. Home now retains scene state on a transient refresh failure and shows a stale-data warning. User-selected panels and rooms are no longer overwritten by deferred URL initialization. The reduced-motion preference is read before starting character movement, and captures wait for current visible images to load. Scene descriptions, panel names, close controls and focus return were added or localized; the existing global reduced-motion rules remain in place.

A Chromium attempt timed out while Home was navigating; the following full run passed. WebKit had a similar Home navigation timeout and a later timeout on the introduction page. Another WebKit attempt sampled an image during a sprite-source change; after the motion and image-wait fixes the full run passed. Development Fast Refresh was observed, but the cause of the navigation timeouts is not established; the previous intermittent kitchen timeout therefore cannot be declared fully resolved. Logs are `.e2e/w121-shell-chromium-final2.log`, `.e2e/w121-shell-chromium-diagnostic.log`, `.e2e/w121-shell-firefox-final.log`, `.e2e/w121-shell-webkit-final.log`, `.e2e/w121-shell-webkit-retry.log`, `.e2e/w121-shell-webkit-motion.log`, and `.e2e/w121-shell-webkit-motion-retry.log`.

Chinese product copy was expanded throughout human pages, including the questionnaire and public privacy, how-it-works and safety pages. The safety translation is shown only when the policy source hash matches; otherwise the current English policy is shown with a Chinese notice. User-authored names and text are preserved. Coverage is still incomplete: examples include some dynamic approval prompts and generated activity/world text, world-page accessible labels, settings range descriptions and some safety-log values. Dates and numbers are not localized everywhere. These are open work, not a complete translation audit.

Docker is installed but `docker info` could not reach its existing daemon, so a Linux container CLI run was not possible; nothing was installed or started to change that. The macOS local CLI, synthetic bearer MCP and JavaScript-disabled `/play` are exercised by the local/browser flows. Actual Claude CIMD and ChatGPT dynamic-registration clients, Linux, Windows/WSL and physical devices were not tested. OAuth protocol unit tests are not a substitute for real clients. The environment uses Node 26.7.0 despite the project requiring Node 24.

## First pass: pre-shell historical results

## Method and evidence

Run `ASW_E2E_PORT=9800 ASW_E2E_ENGINE=<chromium|firefox|webkit> ASW_COMPAT=1 pnpm e2e:browser`. Screenshots and machine-readable viewport metrics are written under `.e2e/compat/<engine>/`; `.e2e` is local and ignored by Git. Each image name includes its viewport and page. The check measures document width against viewport width, waits for image decoding, and captures full pages with reduced motion. It does not prove every control's hit area, contrast, keyboard sequence, translated string, or visual quality. Screenshots are synthetic, not production evidence.

| Engine | 375×812 | 768×1024 | 1280×800 | 1920×1080 | Full browser flow |
| --- | --- | --- | --- | --- | --- |
| Chromium | 15 screenshots; width/select checks pass | 15; pass | 15; pass | 15; pass | Pass on merged tree |
| Firefox | 15 screenshots; width/select checks pass | 15; pass | 15; pass | 15; pass | Pass on retry |
| WebKit | 15 screenshots; width/select checks pass | 15; pass | 15; pass | 15; pass | Pass on retry |

Each engine has 60 screenshots and 60 measurement records. No document-level horizontal overflow or select under 44×44 was detected in these captures. Each viewport covers all three Home rooms, the questionnaire (EN and ZH), Plaza, the Library preview and `/places/library_corner` page, Arcade place preview, Activity Room, spectator table, settings, age gate (EN and ZH), and agent chat. The independent blocked-list section on settings can still be loading in a capture. See the corresponding `home-metrics.json`, `table-metrics.json`, and `chat-metrics.json` beside the images.

The merged Firefox first attempt timed out waiting for the fridge after clicking Kitchen; the retry passed after waiting for page readiness. The merged WebKit first attempt timed out at the same point even with that wait; its isolated retry passed. The underlying intermittent cause has not been established. Earlier pre-merge WebKit runs also saw a home-visit room timeout and a later missing form-result timeout; subsequent runs passed after the driver waited for approval responses and form navigation. Logs are `.e2e/w121-merged-firefox.log`, `.e2e/w121-merged-firefox-retry.log`, `.e2e/w121-merged-webkit.log`, and `.e2e/w121-merged-webkit-retry.log`.

The JavaScript-disabled browser check establishes that `/play` renders action forms, can refresh, and submits the wait form successfully; it does not submit every possible agent action. Static profile fields, age-gate copy, and selected settings labels gained Chinese translations. Dream and safety-log dates use the selected language with an explicit UTC zone. The WebKit select styling was changed after screenshots showed a visually short native select; the final matrix checks its bounds. The global focus and reduced-motion rules were present before this order; the matrix requests reduced motion but is not a full keyboard, motion, or contrast audit.

The Arcade screenshot is the Plaza's Arcade place preview. The existing browser flow separately checks the spectator replay; an interactive arcade screen was not captured by this matrix. The chat image is the agent's `/play` page after a staged conversation, not a human private-chat interface. The questionnaire image is a full Home page containing the card.

## Local platform checks

- `ASW_E2E_PORT=9800 pnpm e2e:local` passed on the merged tree with a fresh local database, including the macOS shell CLI, bearer MCP, activity and arcade flows. See `.e2e/w121-merged-local.log`.
- `ASW_E2E_PORT=9800 ASW_E2E_ENGINE=<engine> ASW_COMPAT=1 pnpm e2e:browser` passed for Chromium, Firefox and WebKit on the merged tree; the latter two required the retries above.
- Existing OAuth unit tests cover synthetic Claude-shaped metadata, dynamic registration, PKCE and bearer-key MCP; they are not a network integration test of the actual services.

## Remaining limitations

- Translation coverage is incomplete: examples include questionnaire “Choose what others may see” and “Confirm …'s card”, settings “On by default”, place-page “Tables here” and “No visible tables”, plus authentication, safety, public informational pages, dynamic notices and numerous Home/Plaza strings. User-authored content must not be translated by dictionary substitution. Not all pages expose the language switch. Date and number localization is partial.
- The target-size scan counts individual visible controls below 44×44, including inline links and checkboxes whose enclosing labels may be larger; this is a triage signal, not a definitive hit-area audit. For example, the Chromium 375px questionnaire-zh capture counted 28 visible individual controls below 44×44; the hit areas of associated labels were not measured. Focus order, contrast, all alt text and physical touch behavior require further review.
- Linux CLI and Windows/WSL were not run. Real Claude and ChatGPT connectors were not contacted; protocol unit tests and a local synthetic MCP flow cannot establish those clients' interoperability. The OAuth e2e script also opens a callback on another ephemeral port, so it was not run under this work order's single-port restriction.

## References

- [Playwright browsers and local binary paths](https://playwright.dev/docs/browsers); [browser launch](https://playwright.dev/docs/api/class-browsertype).
- [MCP authorization evolution](https://blog.modelcontextprotocol.io/posts/2026-07-28/) and the project's [MCP OAuth profile](MCP_OAUTH.md). Dynamic registration remains a backwards-compatibility path in that specification revision; it is not a real-client test.
