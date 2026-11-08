# Pull and integrate the Penny shop and wardrobe handoff

## Retrieve this delivery

In an existing clone, first preserve your own uncommitted work, then:

```sh
git fetch origin feat/penny-shop-grid-handoff
git switch -c feat/penny-shop-grid-integration --track origin/feat/penny-shop-grid-handoff
python3 docs/activities/penny-shop/verify-overlay.py
```

Choose a different local branch name if it already exists. This delivery is based on main commit `f0aff49492ff6f200d1ff68a6d5fc59b9fd19ebb`. It includes the earlier 530 accepted accessory PNGs directly, so no second art branch checkout is required. Application source is preserved from that main baseline.

If integrating into a newer owner branch instead, merge this handoff branch through your normal review workflow and resolve changes against the current files. Do not replace the repository with a ZIP directory. Do not copy application source from the old accepted-art branch.

## Start here

1. Read `AGENT-TASK.md`, `INTERACTION.md`, `DATA-AND-API.md` and `IMPLEMENTATION-PLAN.md` for the shop.
2. Read `CLOSET-INTEGRATION.md` for the house wardrobe, owned-item details and the current owner/agent API boundary.
3. Read `ANIMATION-COVERAGE.md` before changing wearable animation loading.
4. Compare current source blobs with `upstream-snapshot.json`. Inspect current AGENTS.md and folder ownership; JL coordinates shared contracts/services.

The approved flow is Plaza day/night → storefront click → scrollable ₳ product grid → close to the same Plaza. There is no shop-interior scene. The home wardrobe is a separate owned-item view; opening it must not purchase or equip anything.

## Preview without installing the app

From the repository root:

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory public
```

Open `http://127.0.0.1:8765/demos/penny-shop-grid/index.html` for day or append `?time=night`. Click the storefront, scroll the item grid, select an item and open its confirmation preview. Close it to return to the original Plaza. This reference has no real purchase side effects.

With the Next app running, the same reference is available at `/demos/penny-shop-grid/index.html`. Its screenshot/browser receipts describe the reference, not a production integration that has already happened.

## Files already in production paths

| Repository path | Purpose |
| --- | --- |
| `public/assets/penny-kit/home/` | Living-room bases, transparent wardrobe, wardrobe-interior backgrounds, placement/hotspot patches and item slots |
| `public/assets/penny-kit/shop/` | Approved Plaza storefront day/night, placement and bench mask; auxiliary coin/tag images |
| `public/assets/penny-kit/integration-manifest.json` | Scene dimensions, layering, anchors and item night-lighting contract |
| `public/assets/wardrobe/` | Earlier accepted full-frame accessory art, supported pose frames, anchors and card icons |
| `public/demos/penny-shop-grid/` | Self-contained approved reference interaction, ₳ catalog, screenshots and past browser checks |
| `docs/activities/penny-shop/art-reference/` | English art notes, review images, retained scene source and offline wardrobe rebuild inputs; the duplicated `public/` subtree is reference material |

Production imports images from the root `public/assets/` paths, not from the art-reference copy. Do not run the artwork generator to integrate the assets. Never use an item-filled preview PNG as an interactive background.

## Application work still required

The receiving agent implements the React popup and connects the existing authenticated purchase service according to the plan. It also implements the owned-item read surface required for the house wardrobe. This branch supplies the assets, reference behavior and exact integration requirements; pulling it does not automatically replace the current production UI.

Owner-side persistent equip/move actions are not authorized by an existing endpoint. Do not fake an agent principal or silently widen permissions. Local try-on can be nonpersistent; persistent actions require JL's explicit API/permission work. Dynamic price changes require transactional quote protection before activation. Unsupported hat poses are not considered fitted merely because a static PNG exists.

Complete `ACCEPTANCE.md`, the closet checks and relevant service/component tests, then run repository-required `pnpm check` before opening the integration PR. Attach actual app screenshots and test results. No deployment or merge is implied by this handoff push.
