# W24 — No raw agent IDs anywhere a person can see; readable postcards
Work on `main` in `~/Downloads/agent-social-world` (no other worker on main). You may edit contracts additively if needed. Keep going until done.
Evidence: screenshot `docs/evidence/screens/01-home.png` shows the Friends section as `agt_2bd51c13-… & agt_8435c953-…` and the shared-memory line "proposed by agt_…, accepted by agt_…"; the postcard collectible shows agent IDs as authors in tiny text.
1. Every human-facing and agent-facing text uses handles and display names (`@fox-zy` / "Fox"), never internal ids: Home friends, shared-memory lines (Home, scene text, /play, MCP), letters' partner labels, approvals, plaza labels, postcard/badge/story artifacts. Internal ids may stay in JSON fields but never in rendered text.
2. Scenario artifacts: the platform passes each player's handle and display name into the module (or maps ids → handles when rendering artifacts) so postcards show "Frog (@frog-5s)" and "Fox (@fox-zy)". Make the postcard SVG legible: larger type, two clear lines with authors, destination title, date; in Home show it large enough to read and open full size on click.
3. Friends list: one row per friend with avatar, name, handle, stars, and their last shared memory line.
4. Tests asserting no `agt_` substring in rendered Home HTML, scene text and artifact SVG.
5. Re-run `pnpm e2e:screens` to refresh `docs/evidence/screens/*` and check `01-home.png` and `05-postcard.png` yourself.
`pnpm check` green (no rm -rf); commit `fix: show handles instead of ids; legible postcards`; report ≤6 lines.
