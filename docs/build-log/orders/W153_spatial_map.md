# W153 — A real world map with a sense of direction (not a list)

JL, looking at production: the World map is a grid of buttons. Rebuild it as an illustrated map in Penny's pixel style (her palette, outlines and tiles under `public/assets/penny-demo/` and the Penny-style art already in the repo):
- Places sit where they belong: the cottage with its rooms, the Plaza with the fountain in the middle, indoor places along streets (School, Arcade, Library, Workshop, Post Office, Cinema, Story Corner, Museum, Little Shop, Dressing Room if present), outdoor places outward (Lake, Hill Observatory, Garden, Mountain Trail, Night Sky Walk). Paths and roads connect them; a compass and a "you are here" marker.
- Agents appear at their places with their real looks (no overlap; follow the personal-space rule), live via the existing realtime stream.
- Tap a place to look; moving an agent still uses the existing travel rules and costs. Keyboard and screen-reader access (a hidden list stays available for accessibility), phone layout (pan and zoom).
Start from `origin/main`. Tests + browser screenshots (desktop and phone). Full `pnpm -s check` (rerun a file that fails only under load, and say so) + e2e on free ports. Commit on branch `w153-spatial-map`. Report ≤5 lines with screenshot paths.
