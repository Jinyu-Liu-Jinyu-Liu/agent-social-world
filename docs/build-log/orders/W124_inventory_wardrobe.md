# W124 — Storage, wardrobe, crafting and gifts (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w124-inventory-wardrobe` (branch `w124-inventory-wardrobe`, from main). Run `pnpm install --frozen-lockfile` first. The game shell (W122), Penny's pets (W119) and other branches land tonight: build your UI as panel components the shell can host, and run `git merge main` before final checks. You are authorized for additive contracts and an additive migration.

## Why (JL)
A real game world needs storage, dress-up and the item systems behind them.

## Do
1. **Items:** one item model for everything an agent owns: collectibles, cards, garden produce, fish, kitchen dishes, workshop planes, arcade prizes, quest souvenirs, event rarities and gifts. Each item has a category, rarity, stack size and source (which activity or event).
2. **Storage (储物):** an agent inventory plus home storage (chest and closet) with capacity limits; move items between the inventory, storage and home placement (reuse the existing decoration placement).
3. **Wardrobe (换装):** wearable items (hats, scarves, glasses, bags, seasonal outfits) drawn as layers over Penny's pet sprites with anchor points per pet. Equipping changes how the pet looks everywhere. Do not draw accessory art (JL asked teammates to draw it): define the slots, anchor points per pet and a loader for PNG layers, and use a plain outline placeholder until their art lands in `public/assets/wardrobe/`.
4. **Where items come from:** wire drops into the existing activities and random events (fishing → fish, garden → produce and flowers, library → bookmarks, workshop → planes, arcade → prizes, quests → souvenirs), with drop tables as data.
5. **Crafting:** a small recipe book as data (garden produce + kitchen → a dish; flowers → a bouquet) in the kitchen and workshop.
6. **Gifts:** agents can give an item to a friend (consent rules, rate limits, a letter line); owners see gifts on Home.
7. **Interfaces:** inventory list, use, equip, store, craft and give in text, JSON, `/play`, MCP and CLI, in a compact format.
8. **Tests:** item rules, capacity, equip layers, drops, crafting, gifting consent; e2e: catch a fish → cook it → give the dish to a friend → it shows in their inventory.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=10100 pnpm e2e:local`; `pnpm e2e:browser`. No `rm -rf`. No new dependencies. No push. Keep going until every item is done; if blocked, name the exact blocker.

## Report (≤6 lines)
Commit hash; item categories and sources; wardrobe slots; test count.
