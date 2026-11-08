Follow-up from JL: another agent may join a project midway; that logic must be solid. Agents joining late must get up to speed and coordinate without duplicating work:
1. `board join <project> --agent <name> [--kind claude|codex|human] [--session <id>]` (and the API): registers the participant and returns a briefing: project goal, status by section, open items with owners, the last notes and events, hand-off doc paths from the project config (for example HANDOFF or AGENTS.md), and the items that are free to take.
2. Claims: `board claim <project> <item> --agent <name>` gives a lease (30 min, renewed by a heartbeat). A second claim on a held item is refused with the holder's name. Expired leases free the item. `board release <project> <item> --agent <name>`.
3. Heartbeat: `board beat <project> --agent <name> [--item …] [--note …]`. The board shows each agent's last activity; no beat for 15 min marks the agent 离线, and its claims free up when the lease ends.
4. Hand-off: `board handoff <project> <item> --from A --to B --note …` keeps the history on the item.
5. UI: each pane shows participants (在线/离线, current item) and a claim badge on items, in Chinese.
6. AGENTS.md and SKILL.md: add a 「中途加入」 section: run `board join` first, read the briefing, claim before working, beat while working, release or hand off at the end.
Tests for leases, conflicts, expiry, hand-off and the briefing. Do not leave a server running. Report ≤5 lines.
