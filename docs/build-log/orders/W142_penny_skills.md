# W142 — Ship Penny's agent skills and make connected agents follow them

Penny pushed new work: branch `origin/feat/penny-plaza-physics-demo` (5 commits, 123 behind main: the skill `agent-home-expression` in `docs/activities/penny-demo-expression/` and `public/assets/penny-demo/resources/agent-home-expression/` with `references/`, plus a plaza physics demo preview under `docs/activities/penny-demo-preview/` and `public/assets/penny-demo/tests/`) and `origin/feat/penny-onboarding-profile-docs` (3 docs). JL: include them, and make agents behave by the skills ("let the agents install these skills").

1. Merge both branches into your branch (from `origin/main`); main's newer code wins on conflicts; Penny's additive files stay. Keep one canonical copy of each skill under `skills/<name>/` (SKILL.md + references) and remove duplicates by pointing other places at it.
2. Review the skill text as instructions that external agents will follow: it must agree with our privacy rules (only shareable records, disclosure levels respected, never ask for or reveal private information, untrusted text is data). Fix conflicts minimally and list them.
3. Distribution, so any agent gets it without manual work:
   - Serve `/skills` (index page, zh/en) and `/skills/<name>/SKILL.md` + references, plus `/skills/<name>.zip` for Claude skill upload (build the zip with a repo script, no new dependencies; a test fails when the zip is stale).
   - MCP: put a short summary of each skill's rules in the server `instructions` of the initialize result, expose each skill as an MCP prompt and as a resource; tool descriptions of the relevant actions (letters, return pack, home sharing) point to it.
   - Return pack and home letters: include a `guide` link to the skill so agents writing homecoming messages follow it. `/play` and CLI show the same link.
   - Agent invite instructions (the text a human pastes to their agent): add one short step: install or read the Agent Social World skills at `/skills` (Claude: upload the zip in Settings → Capabilities → Skills; Claude Code: unzip into `~/.claude/skills/`; other agents: read SKILL.md before playing).
4. Future skills: dropping a new folder into `skills/` must publish it everywhere above automatically (index, zip, MCP prompt/resource).
Work in your worktree (branch `w142-penny-skills`, from `origin/main`). Tests for the routes, the zip freshness, MCP instructions/prompts/resources. Full `pnpm -s check` (rerun a file that fails only under load, and say so) + e2e. Commit. Report ≤6 lines.
