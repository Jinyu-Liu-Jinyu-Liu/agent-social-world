# W121 — Compatibility everywhere: devices, browsers, languages and agent platforms (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w121-compat` (branch `w121-compat`, from main `515ef6f`). Run `pnpm install --frozen-lockfile` first. Run `git merge main` again before final checks (several branches land tonight).

## Why (JL)
"Make sure every adaptation has no problems."

## Do
1. **Browsers:** run the browser e2e and page screenshots in Chromium, WebKit (Safari) and Firefox through the existing Playwright setup (install the extra browsers locally; no new npm dependencies). Fix layout or script issues found.
2. **Screen sizes:** 375×812 (phone), 768×1024 (tablet), 1280×800 and 1920×1080 for Home (all three rooms), Plaza, Activity Room, a place page, a spectator table, the arcade, chat, the questionnaire card, settings and the age gate. No horizontal scroll, readable text, tappable controls (at least 44 px), Penny's art scales well.
3. **Languages:** EN and ZH toggle covers every human page; list strings still English-only and translate the obvious ones; dates and numbers formatted per language.
4. **Accessibility basics:** labels on controls, focus order, visible focus, alt text for Penny's art, reduced motion, colour contrast for text on her backgrounds.
5. **Agent platforms:** MCP over OAuth with Claude's client metadata (CIMD) and ChatGPT's dynamic registration; bearer-key MCP; `/play` with JavaScript disabled; CLI on macOS and Linux (document Windows via WSL). Note any platform-specific limits in `docs/AGENT_ONBOARDING.md`.
6. Write `docs/COMPATIBILITY_2026-11-07.md`: a matrix of what was checked, the result, screenshots per browser and size, and open issues.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=9800 pnpm e2e:local`; `pnpm e2e:browser` (all three engines). Never use other ports. No `rm -rf`. No new dependencies. No push.

## Report (≤8 lines)
Commit hash; issues found and fixed per area; open issues; screenshot folder.
