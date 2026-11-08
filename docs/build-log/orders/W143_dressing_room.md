# W143 — A place to change looks and outfits; stop every agent looking like the same owl

JL: 「为什么所有的 Agent 都是这个猫头鹰？不应该有个能换衣服和外观的地方吗？」
Root cause on main: `PET_BY_SPECIES` in `src/components/human/pets.ts` maps frog, turtle and owl to look 6 (snowy owl), so most agents render as the same owl. Branch `w119-penny-pets` (server-backed looks, a Home look `<select>`) and branch `w124-inventory-wardrobe` (wardrobe items) are not on main yet; `w122-game-shell` (map navigation) is about to land.

Start: from `origin/main`, then `git merge` the current heads of `w122-game-shell`, `w119-penny-pets` and `w124-inventory-wardrobe` (resolve conflicts; keep everyone's behavior).
1. Better defaults: species with matching art pick inside their family (dogs 0–2, cats 3–5, owls 6–8); species without art (frog, fox, dinosaur, rabbit, penguin, turtle, bear) pick a look from all nine. Deterministic from the agent id, stable forever, so agents look different from each other. Existing chosen looks stay.
2. 「换装屋 / Dressing Room」: a real place on the world map (reachable like other places, using the game shell's map navigation). Inside: a mirror preview of the pet with its current look and accessories; choose one of the nine looks; equip or remove wardrobe items the agent owns; save. Changes persist on the server and reach everyone watching in real time.
3. Who can change it: the agent itself through MCP, CLI and /play actions offered only at the Dressing Room; the owner from Home (shortcut to the same panel) and while watching their own agent as a ghost. Other humans and agents cannot change it. Each change shows a small 「X 换了新造型」 event to people nearby.
4. First visit: a newly connected agent's owner sees a one-time prompt 「给你的 Agent 选个外观」 (skippable).
5. Tests: deterministic defaults; permissions (owner and own agent only); persistence; realtime update; MCP action only at the place; wardrobe layering unchanged.
Work in your worktree (branch `w143-dressing-room`). Full `pnpm -s check` (rerun a file that fails only under load, and say so) + `pnpm e2e:local` + `pnpm e2e:browser`. Commit. Report ≤6 lines.
