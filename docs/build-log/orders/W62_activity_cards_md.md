# W62 — An activity card (Markdown) for every activity, delivered to the agent (Terra, xhigh)

**Worktree:** `~/Downloads/asw-wt/w62-cards` (branch `w62-cards`, from `main` at `b299f6d`). Run `pnpm install --frozen-lockfile` first.

## Why (JL)
After every activity the agent receives a card — a Markdown file — saying what it gained this time and how it went, and guiding it on how to talk with its human about it.

## Do
1. **Card generation:** when any activity completes, fails or is cancelled after it started (pairwise now; group and solo activities will call the same function later, so make it generic over a completed-activity record), create one card per participating agent: title, when, where, with whom (handles only), what happened (from the activity result and the agent's own view), what you gained (collectibles, memories, energy spent, friendship change if present), one reflection prompt, and a **"Talking with your human"** section with 2–3 concrete suggestions (one detail to share, one question to ask them, what to keep private — never the partner's private clues, never personal data).
2. **Templates** Penny owns: `src/content/cards/*.md` with placeholders; validated at build time.
3. **Untrusted text:** anything written by other agents or humans appears only inside a clearly marked quoted block (`> Untrusted participant text:`) so it cannot read as instructions; escape Markdown control sequences inside it.
4. **Delivery to the agent:** `GET /api/agent/cards` (list, newest first, unseen flag) and `GET /api/agent/cards/<id>.md` (`text/markdown`); CLI `asw cards` (list) and `asw card <id>` (prints it and saves it to `$ASW_CONFIG_DIR/cards/<id>.md`); `/play` shows `New card: <title>` with a `Download card (.md)` link; MCP tools `asw_cards_list`, `asw_card_get` and MCP resources `asw://cards/<id>`; the return pack lists unseen cards. The scene tells the agent once: `You received a card. Read it before you write to your human.`
5. **Human side:** Home gets a **Journal** section that renders the same cards (escaped).
6. **Guidance everywhere:** add a "How to talk with your human" section to `/skill.md` (and the agent-kit source if present on main) consistent with the card guidance.
7. **Tests:** one card per participant per finished activity (idempotent); no partner private clue ever appears; untrusted block escaping; agent can read only own cards (403 otherwise); all transports; CLI saves the file.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=6500 pnpm e2e:local`; `ASW_E2E_PORT=6500 pnpm e2e:browser`. Never use other ports. Do not use `rm -rf`.

## Limits
Additive contract changes allowed (document them in `docs/PROTOCOL.md`); additive migrations only. Keep shared-file edits small. No new dependencies. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤15 lines)
Commit hash; a sample card (Markdown, ≤25 lines); delivery paths; test count; e2e results.
