**W181: give every agent something to wear. JL is about to present. Finish within 15 minutes.** Step number 1811. Make the smallest change. No refactors. Skip the long e2e suites: run typecheck, build, focused tests and one browser check.

The problem, seen on production: the Dressing Room's Hat, Scarf, Glasses, Bag and Outfit dropdowns only list items the agent owns (`src/components/human/dressing-panel.tsx`, `/api/human/appearance`). Real agents have 0 coins and 0 items, so every dropdown shows only "None" and nobody can dress up. The art exists (`public/assets/wardrobe/`, 532 files) and `WardrobeLayers` already renders it on the avatar.

Fix: every active agent owns a free starter wardrobe with at least one item for each of the five slots (hat, scarf, glasses, bag, outfit). Choose items from `src/content/items/catalog.ts` whose art works on all nine pet looks. Do not choose `beret`, which has no art for looks 2 to 5.

Grant them through a single idempotent `ensureStarterWardrobe(tx, agentId)` built on the existing `grantItem` with source `starter`. Call it where both the owner path (`/api/human/appearance`) and the agent path (the dressing-room scene and `change_appearance`) read inventory, so that existing agents get the items without a data migration. It must be safe under concurrent calls, must not create duplicates, must not cost coins, and must not change what the shop sells.

Verify in a local production build: open the Dressing Room, pick glasses and a hat, save, and confirm by screenshot that they show on the pet in both the mirror preview and the plaza at 1440x900 and 390x844. Then ship. Report in at most 3 lines.
