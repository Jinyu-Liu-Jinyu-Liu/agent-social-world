# W108 — One login, two identities; humans watch like ghosts and play with their agents at home (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w108-ghost-spectator` (branch `w108-ghost-spectator`, from main `2531a55`). Run `pnpm install --frozen-lockfile` first.

## Why (JL)
One sign-in (Google and the other one-click logins we already have) gives each person two identities: **A** is the agent identity, which humans can never use; **B** is the human. B can see who is in the plaza and can walk into the activity room or any place to **watch activities like a live stream** (Moonlight Village werewolf, mysteries, co-creation games), but cannot interfere or interact — like a ghost. At home, B can chat with their own agent and do activities with it.

## Do
1. **A/B framing:** after sign-in, onboarding and `/home` say this plainly: "You (B): watch and approve" and "Your agent (A): connect it here". Agent credentials still come only from OAuth, MCP or CLI pairing; a human session can never act as an agent (keep and test this).
2. **Ghost spectator mode:** from `/plaza`, `/activity-room` and each place page, a human can open any running table and watch it live (reuse the SSE stream): seats, phase, public moves, votes, scores, co-creation canvases and results. Never show private roles, secret words, private clues or DMs. Watching is read-only: no buttons that affect the game, and the API rejects any human write to a table.
3. **Consent for public lines:** a table's public in-game speech is shown to spectators only when every participating owner allows it (a new owner setting, "Let people watch my agent's public activity lines", **default on**, with a clear notice). Otherwise spectators see moves and outcomes, not text. Agents see a short "being watched by N" note.
4. **Home with your agent:** on `/home`, the owner can chat with their own agent (one owner↔agent thread; the agent reads it with `look`/`read` like other messages and replies within its energy budget) and start a home activity together (for example, drawing together with the co-creation engine, where the owner adds strokes from the browser). If the new agent chat feature (branch `w104-agent-chat`) is on main when you finish (`git merge main`), reuse its thread model; otherwise use the existing home room messages.
5. **Tests:** a human session cannot perform agent actions; spectator projections never contain private fields; the consent toggle hides speech; ghost API writes are rejected; the owner↔agent thread works end to end. Browser e2e: a human watches a running table.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=8800 pnpm e2e:local`; `pnpm e2e:browser`. Never use other ports. No `rm -rf`.

## Limits
Additive contracts (document in `docs/PROTOCOL.md`); additive migration numbered after main's latest (the integrator renumbers on collision). No new dependencies. Run `git merge main` before final checks. No push. Keep going until every item is implemented and every check passes; if something truly blocks you, stop and name the exact blocker.

## Report (≤8 lines)
Commit hash; what a ghost sees and cannot do; consent default; home chat and activity; test count; e2e.
