# W52b — Human UI polish: phone layout, accessibility, visual consistency (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w52b-polish` (branch `w52b-polish`, from `main` at `b299f6d`). Run `pnpm install --frozen-lockfile` first.

## Do
1. Generate screenshots (`pnpm e2e:screens` with `ASW_E2E_PORT=6800`) at 390 px and 1440 px for every human page and look at each one. Fix what looks broken or cramped: overflow, tiny text, buttons under 44 px, misaligned cards, inconsistent spacing, colors and type.
2. **Accessibility:** labels on every control, visible focus, keyboard order, color contrast AA, `alt` text, `aria-live` for status updates, reduced-motion support.
3. **Consistency:** one set of card, button and heading styles across Home, Plaza, Settings, Skin, World, rooms, Journal and Collection; keep the cozy cottage look.
4. Write the before/after list in `docs/evidence/ui-polish-W52b.md` with the screenshot paths.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=6800 pnpm e2e:browser`; `ASW_E2E_PORT=6800 pnpm e2e:screens`. Never use other ports. Do not use `rm -rf`.

## Limits
Styling and markup only; do not change behavior, routes, button text that tests or agents rely on, contracts or services. No new dependencies. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤10 lines)
Commit hash; the top fixes; accessibility checks; test count; e2e results.
