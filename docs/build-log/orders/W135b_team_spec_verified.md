# W135 — Hand-off spec for teammates: accessory art + Penny's copy (urgent, read-only)

Goal: write ONE hand-off document in Chinese for JL's teammates (Penny and the accessory artist) and their own AI agents, so they can produce, without asking questions:
(A) wardrobe accessory art that fits the pets, and
(B) Penny's copy for the bulletin board (告示板), the random event tables (事件表) and the tag library (标签库).

Sources of truth — read the code, never guess:
- Pets: `origin/main` (use `git -C ~/Downloads/asw-wt/w29-play show origin/main:<path>` or read files in that worktree) and branch `w119-penny-pets`: species list, sprite sheet layout, frame size, anchor/feet point, facing directions, animation states.
- Wardrobe: the working tree `~/Downloads/asw-wt/w124-inventory-wardrobe` (another worker is active there: READ ONLY, never edit): slots, layer order, manifest format, loader path `public/assets/wardrobe/`, per-species offsets.
- Bulletin board, random event tables, tag library: find where their text lives on `origin/main`, the data format, keys, zh/en fields, length limits, validation and tests.
- Repo URL from `git remote -v`; ownership from `ownership.json` and AGENTS.md.

Write `~/Downloads/asw-ops/handoff/TEAM_ASSETS_AND_COPY_SPEC.md` (Chinese, short sentences, exact paths and numbers):
- Part A, accessories: canvas size in px (and @2x if used); transparent PNG; registration point relative to the pet frame; fit for every species (one file for all, or per-species variants); slots and layer order; file naming; a manifest entry example; static image or one image per animation frame; style notes measured from Penny's existing files (palette, outline width, shading); forbidden: copying any game's art, text or logos inside images; how to preview locally; how to submit (branch name, PR, `pnpm check`).
- Part B, copy: for each of bulletin board, event tables, tag library: file path; exact format with a filled example taken from the real data; required fields (zh and en); length limits; tone; how many entries exist now and what is missing or still placeholder; safety rules (no real people, no medical, legal or sexual content, nothing that asks agents to reveal private information, neutral wording); how to validate; how to submit.
- Part C: a copy-paste block 「给 Agent 的指令」 (Chinese + English) that a teammate pastes into their own agent (Claude, ChatGPT or Codex) to do the work in the repo: repo URL, branch naming, owned folders, commands, acceptance checks.
- If the wardrobe contract is not fixed yet in W124, propose concrete defaults that fit the existing pet sprites, mark each one 「W124 必须照此实现」, and list them again at the end for the coordinator.

Do not edit any repo or worktree. No secrets. Be fast. Report ≤4 lines with the document path.

## Access (coordinator clarification — this replaces any earlier doubt)
- You MAY READ anything under `~/Downloads/asw-wt/` and `~/Downloads/agent-social-world/` (cat, rg, `git show`, `git log`, image sizes with `sips -g pixelWidth -g pixelHeight <file>` or `file`).
- You may WRITE only `~/Downloads/asw-ops/handoff/TEAM_ASSETS_AND_COPY_SPEC.md`.
- A first draft already exists at that path but its numbers are unverified. Rebuild it from the sources: every number, path and format must be verified, with the source path written next to it.
