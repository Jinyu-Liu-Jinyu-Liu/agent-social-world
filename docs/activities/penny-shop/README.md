# Penny shop: start here

Start with [PULL-AND-INTEGRATE.md](PULL-AND-INTEGRATE.md) for exact fetch, preview and integration commands. All retained scene assets and the earlier530 accepted accessory PNGs are included in this branch at their production paths.

## Approved outcome

Click the storefront in Plaza day/night and directly open a centered, scrollable equipment-style item grid over the same Plaza. Keep the existing game visible behind it. No shop room or route transition is needed. Use original approved PNGs, Penny UI colors and integer **₳** prices. Selection and the footer remain usable while the grid scrolls.

This handoff contains design/reference files and an executable integration plan. It does not itself modify `ShopPanel`, create backend definitions, purchase items or deploy anything.

## Read in order

1. `AGENT-TASK.md`: implementation-agent assignment.
2. `FILE-MAP.json`: provided files, intended application destinations and responsibilities.
3. `INTERACTION.md`: state transitions, pricing rules, exact layout and accessibility.
4. `DATA-AND-API.md`: actual existing API, ID mapping, authoritative prices and integration gaps.
5. `IMPLEMENTATION-PLAN.md`: specific existing/new files and verification tasks.
6. `ACCEPTANCE.md`: visual, interaction and live-purchase acceptance.

After these overlay files are copied into the repository, run `python3 docs/activities/penny-shop/verify-overlay.py` from its root. The script and `asset-manifest.json` travel with the GitHub files; they need only Python's standard library. This verifies approved reference-file integrity, not application behavior.

`upstream-snapshot.json` records GitHub main blobs read on November 7, 2026 (America/New_York). The local Developer checkout was older; the plan follows the verified remote implementation. The snapshot records per-file blob hashes and the pinned main baseline commit. Re-read changed files on the target checkout before applying the plan. The repository's current `AGENTS.md` and folder ownership rules apply.

## What is authoritative

| Concern | Source |
| --- | --- |
| Approved shop appearance | `approved-shop.png`, Figma link below, reference HTML |
| Fully exercised reference interaction | `public/demos/penny-shop-grid/index.html` |
| Original card images | `public/assets/wardrobe/icons/*@2x.png` |
| Proposed nine-item presentation and target price amounts | `presentation-catalog.json` |
| Actual sale eligibility, debit and inventory | Existing server `src/content/shop/catalog.ts` and `src/server/services/coins.ts` after coordinated integration |
| Existing live shop HTTP contract | `src/app/api/human/shop/route.ts`, `src/contracts/shop.ts` |
| Style review already performed | Demo `STYLE-CHECK.md`; `material-audit.md`; `closet-material-compare.png` |

The demo contains US retail research as internal reference. The player sees ₳, never USD or dollar equivalents. No exchange rate or cryptocurrency integration is involved. `GAME_CREDIT` is presentation metadata; existing backend coin accounting remains the same unit.

## Existing application wiring

Current main already has `ShopPanel` in `src/components/human/shop.tsx`, rendered in `HomeView` inside `<GamePanel id="more">` for the active agent. `PlazaPage` links the `little_shop` place to `/home?panel=more#shop`. `GameShell` already owns panel state, Escape handling and focus restoration through `useGamePanels()`.

Use these entry points. Do not embed a second complete HTML document or iframe as production UI. Do not leave the new grid inside the old narrow `.game-panel`; its existing width/scroll rules would change the approved design. Detailed migration and the overlay mount location are in the plan.

## Art scope and style status

The recent shop/home batch was already compared against Penny originals and the style guide. That review is skipped this round. The previous correction removed global sandy noise, refined local wood texture and integrated warm lamp reflection. Approved plaza art, icon bytes and retained item slots stayed unchanged; discarded shop-interior and hanger assets were removed. Exact subjective identity to Penny or Stardew is not claimed.

Use the HTML's original rounded system-font stack in the app. Figma uses a documented Nunito fallback because the system font exported blank there; do not add a font dependency just to reproduce the fallback. Keep the existing game language mechanism for translated labels.

Editable Figma: https://www.figma.com/design/PcRfOOKQJFLIStaSrvVAdF?node-id=4-14. Figma has editable components/text/images and opening/closing/scrolling; the HTML is the reference for filters, selection and confirmation. A flattened screenshot is not the implementation.

## Removed room assets

The discarded shop interiors, their item-filled previews, hanger layers and generators are removed from this handoff. The retained image batch contains the Plaza storefront and home closet only, plus the approved item-grid UI. The standalone demo starts from the approved Plaza image and opens the grid with one storefront click.

## House wardrobe and motion assets

Read [CLOSET-INTEGRATION.md](CLOSET-INTEGRATION.md) for the house wardrobe entry, owned-item details and the verified owner/agent API boundary. Read [ANIMATION-COVERAGE.md](ANIMATION-COVERAGE.md) before using existing pose assets. These documents distinguish delivered art/reference behavior from application tasks still required. The English [art README](art-reference/README.md) supplies exact scene layering and rebuild inputs.
