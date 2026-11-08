# W139 — Multi-project, split-screen project board that any agent can call

JL (with a screenshot of two Claude sessions side by side): he wants the local project board to work like that split view: several panes at once, so he can watch several tasks and projects together, and other agents can use it directly (call it).

Start from the current board in `~/Downloads/asw-ops/dashboard/` (Node stdlib server, SSE, Chinese UI, checklist as main view). Keep everything that works today; the ASW project keeps its current files (`dashboard/checklist.json`, `MASTER_CHECKLIST_2026-11-07.md`).

1. Projects: a user-level registry `~/.agent-board/projects.json` (id, Chinese name, ops directory, which sources exist: runs/, orders/, events log, integration log, checklist, health URL). Register ASW as `asw`. New projects keep their checklist under `~/.agent-board/projects/<id>/` unless their config points elsewhere. Find other projects under `~/Downloads` (max depth 3) that use the same run format (`runs/<name>/status`, `last.md`) and register them READ-ONLY (shown as 只读). Never read `~/Documents/Codex/2026-10-11/` or anything under it.
2. Split screen: layouts 1, 2 side by side, 3, 2×2, and 2×3. Each pane picks a project and a view: 清单, 看板, 合并时间线, 事件, 健康和负载. Layout and pane choices persist (localStorage) and are encoded in the URL so a layout can be bookmarked. One SSE stream, multiplexed by project. Every visible text in Chinese.
3. Agent-callable:
   - HTTP JSON API on the same server: list projects, read a project's state, add or update items (status, override, links), post a progress note, register a project. Bind 127.0.0.1 by default; writes require a token whenever the server listens on a non-loopback host.
   - CLI `dashboard/board` (bash wrapper around a Node script): `board projects`, `board add <project> <status> "<title>"`, `board set <project> <item> <status|auto>`, `board link <project> <item> <W…> ['STEP n']`, `board note <project> "<text>"`, `board register <id> --name … --ops-dir …`. Short Chinese messages, exit codes, `--json` output for agents.
   - `dashboard/AGENTS.md`: how any agent (Claude Code, Codex) uses the CLI and the API, with copy-paste examples.
   - `dashboard/SKILL.md`: a Claude skill draft named `project-board` (frontmatter `name` + one-line `description` that says when to use it: registering a project, reporting task progress, reading status on JL's local multi-project board). Do not install it anywhere; the coordinator installs it.
4. Tests for the registry, the API (including the token rule) and the CLI. Keep it Node stdlib only.
When done, do not leave a server running (the coordinator restarts it). Report ≤6 lines: what changed, which projects were registered (and which read-only), test result.
