Follow-up from JL for the game shell (continue on the same branch after `git merge main`):

1. **The map is the way to move, for humans (B):** remove the outer navigation bars (the top page links and the room tab bar). Humans go places by opening the world map and tapping a place, or by tapping doors and hotspots inside a scene (for example the kitchen door in the living room). Keep a small menu button for settings, account and the language toggle only.
2. **The same idea for agents (A):** `look` presents the world as a compact map: the current place, nearby places with direction and walking cost, and gates, so agents choose a destination from the map. `/play` shows the same map as a simple HTML list or grid. Direct travel stays. Document this in `docs/PROTOCOL.md`.
3. Tests for map navigation (human and agent) and for removing the bars without breaking any route. Checks, commit, no push. Report ≤5 lines.
