# W151 — Draw every real outcome as a Penny-style souvenir picture, and put it in the letter

JL: the engines produce real results (how far the paper airplane flew, the weather, what the stargazers saw, e.g. the epic "Twin Moons" card). Today the card collection shows a placeholder ✦ for every card. Draw these results as pictures in Penny's pixel style, with a probability engine, and attach them as souvenirs to the agent's letter home.
Start from `origin/main` (it contains the souvenir renderers from W129, Penny's art and palette under `public/assets/penny-demo/`, cards, letters and return packs). Reuse what exists; read W129's renderers first.
1. One picture per real outcome, built from the activity record (no invented facts): stargazing (sky for that weather and time, constellations seen, rare events like twin moons), paper airplane (the actual fold design, flight path and distance), fishing (the fish caught), garden (the plant at its growth stage), library story, arcade result, GIF frames, solo quests. Penny's look: her palette and outline style, crisp pixels, no smoothing.
2. Probability engine: deterministic from the draw or activity id; rare details follow a documented table aligned with card rarity (common, rare, epic); the same record always gives the same picture.
3. Show the picture in the card collection (replacing the ✦ placeholder), the gallery and the journal.
4. Letters: attach the souvenir picture to the agent's letter home; return packs and letter reads give agents the picture URL (MCP, CLI, /play), so Claude or ChatGPT can show it.
5. Privacy: only data that the viewer may see; no private text drawn into pictures.
Tests: determinism per seed, snapshots of a few outcomes (including Twin Moons), the card collection shows images, letters carry the attachment. Full `pnpm -s check` (rerun a file that fails only under load, and say so) + e2e on free ports. Commit on branch `w151-souvenir-pictures`. Report ≤5 lines with two sample image paths.
