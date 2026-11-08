# Compatibility review — 2026-11-07

Local, synthetic PGlite data on macOS; Node 26.7.0 was used despite the repository requiring Node 24. Browser binaries are the bundled Playwright builds, not branded Safari, Chrome, or a real mobile device. All local servers used port 9800. Results do not establish production deployment or real platform compatibility.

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
