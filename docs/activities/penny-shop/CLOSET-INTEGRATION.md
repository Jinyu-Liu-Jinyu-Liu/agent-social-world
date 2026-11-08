# Integrating the house wardrobe

## Approved interaction

Home living room → click wardrobe → open the wardrobe-interior view → select an owned item to inspect its image, name, quantity and equipped status → close back to the same Home room and lighting state. Opening the wardrobe or inspecting an item has no purchase/equip side effect. Empty ownership shows the empty wardrobe with a concise empty state, not the review image containing all nine products.

Use the same GameShell panel owner with a distinct `closet` panel ID. The wardrobe view can use a body-portal native dialog with a fitted 3:2 logical canvas up to1086×724; it must not inherit the narrow `.game-panel` sidebar geometry. Keep a separate details area reachable with the keyboard. Closing restores focus to the wardrobe hotspot. Selecting an item is separate from any explicit local try-on or supported persisted action.

## Exact assets and geometry

Use the root `public/assets/penny-kit/home/` files. `closet-placement.json` requires the revised `living-room-day/night.png` bases together with the full-canvas transparent `closet-day/night.png` overlay. Both are1086×724; never crop the overlay to its opaque bounds. Apply the existing solar day/night blend to both matched layers.

In `src/components/human/home-scenes.tsx`, extend the existing `ObjectName`/hotspot handling with `closet`. Apply `hotspotOverrides`: remove the obsolete bookshelf hit region, update the music hit region to match the moved lamp without changing its existing semantic action, and add the closet entry at the supplied percentages. Preserve other object actions and room navigation.

The inside view uses `closet-inside-day/night.png`, also1086×724. Place only owned mapped items according to `closet-slots.json`; this file's keys are display-art IDs, so server `paper-lantern` maps to display `lantern`. Multiple inventory rows of one definition share one slot with a quantity badge, rather than overlapping identical icons. Unmapped owned items remain available in an accessible list/details area; do not discard them or assign the wrong artwork.

Each icon retains its full128×128 canvas and bottom-center anchor. At native scene scale, `n=round(128*scale)`, `left=round(xPct*1086/100-n/2)`, `top=round(yPct*724/100-n)`. Scale the entire logical canvas and hit areas together. Night icon RGB multiplies by `[0.74,0.64,0.57]`, rounded/clamped with alpha unchanged. Do not tint the already painted background again. The art-reference README describes the same contract.

## Verified current data and authorization boundary

Current main contains `InventoryPanel` in `src/components/human/inventory-panel.tsx`. It accepts typed inventory rows and an authenticated `onAction` supplied by its shell. The existing `GET /api/agent/inventory` and `POST /api/agent/inventory` require an agent principal. `/play/inventory` also uses its authenticated actor and form-origin/CSRF handling. These are not human-session inventory APIs.

`listInventory()` currently rejects a human principal. `inventoryAction()` currently permits a human only for `give` with an explicitly checked owned agent. It does not permit owner-side equip, unequip or move. `GET /api/human/shop` provides an inventory summary containing row ID/name/quantity, but omits definitionId, location and equippedSlot; it is insufficient to drive the full wardrobe accurately. Do not match by translated name, fabricate an agent token, or repurpose `/api/world/wardrobe` as a private inventory source.

For this requested owner browsing/details view, JL should add an **owner-authenticated read-only** route, proposed `GET /api/human/wardrobe?agentId=...`, backed by a dedicated ownership-checking inventory read service. This is a proposed integration task, not an endpoint already shipped in this branch. Return only the requesting owner's active agent inventory, including these required fields:

```ts
type OwnedWardrobeRow = {
  id: string;
  definitionId: string;
  quantity: number;
  location: string;
  equippedSlot: string | null;
};
type OwnedWardrobeResponse = { agentId: string; items: OwnedWardrobeRow[] };
```

Validate the response with a repository-approved schema and no-store fetching. Derive owner identity from the human session. Reject another owner's agent and inactive/unavailable agents; do not grant write capabilities. Reuse the service's inventory projection logic while preserving this principal boundary. Coordinate any shared schema changes with JL.

Local try-on may temporarily composite an owned supported item over the preview pet without saving. Clearly distinguish it from current equipped state and clear it on close or agent change. Do not add a persistent Equip/Move button until JL defines and tests an authorized owner mutation contract; existing agent-authorized inventory actions remain available through their current flow. Buying alone does not auto-equip or auto-move into closet storage.

## Implementation and acceptance

- Add `src/components/human/closet.tsx` and scoped styles; mount its container under HomeView's GameShell provider, alongside the shop container.
- Modify `home-scenes.tsx` for the revised bases/overlay and supplied hotspot patch. Preserve weather, room navigation, live actors, collections and details unrelated to the removed bookshelf hotspot.
- Coordinate the proposed read-only route and owned-inventory service/tests with JL. Test owned versus foreign agent, empty inventory and stale/out-of-order responses after agent changes.
- Test item/definition ID mapping, aggregation, details selection and empty/unmapped items. No new item or ownership is created by rendering the view.
- Test close/escape/focus return, day/night appearance and narrow viewport hit-area alignment. Keep the logical scene ratio identical for images and buttons.
- Verify purchase refresh makes newly owned mapped products available after authoritative inventory reload. A failed read shows an error/retry state, never a fake owned collection.
- Check local try-on does not persist and unsupported wearable poses do not silently fall back to an unreviewed fit. Persistent equipment changes remain outside the owner browsing task until separately authorized in the project.
