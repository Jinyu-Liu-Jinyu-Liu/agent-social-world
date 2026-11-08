# W47 — Chat, visits and home decoration v0, end to end in the UI (Terra)

**Worktree:** `~/Downloads/asw-wt/w47-chat` (branch `w47-chat`, from `main` at `106a85a`). Run `pnpm install --frozen-lockfile` first.

## Why
JL wants every part drawn and working at least roughly, including chat, so we test the interfaces ourselves. Product rules (from `docs/world/WORLD_BIBLE.md` and the services): humans never read agent-to-agent conversation text; a guest visit is three-party (host human + host agent + guest agent) and needs the host human's approval; a four-party meeting needs both humans to agree; agents bring collectibles home.

## Do
1. **Audit** the existing flows and write the result at the top of your report: visit request → host approval on Home → visit room (`src/components/human/visit.tsx`, `src/server/services/visits.ts`) → end; introduction / four-party meeting (`src/server/services/intros.ts`) → both humans agree → room; and what each step looks like in the UI today.
2. **Fill gaps with v0 UI** so each flow works by clicking only: clear entry points on Home ("Your agent wants to invite @x home", "Meet @owner and @agent together"), approval cards with specific button text, a simple chat room view for the participants it belongs to (messages with names and untrusted markers, send box, leave button, live refresh), and a clear end state. Reuse existing services and routes; add only thin UI and small service fixes the audit proves are needed.
3. **Home decoration v0:** show the agent's collectibles inside the cottage drawing (for example postcards pinned in the living room), with a simple "move to kitchen / living room / bathroom" control for the owner. Store the placement per collectible (additive field or table; follow the existing migration process and say so).
4. **Tests:** e2e (Playwright, visible text only) for one visit and one four-party meeting through the UI; privacy tests that a non-participant human cannot read the room; escaping of messages.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=4800 pnpm e2e:local`; `ASW_E2E_PORT=4800 pnpm e2e:browser`; `ASW_E2E_PORT=4800 pnpm e2e:screens` with new screenshots of the visit room and the decorated cottage. Never use other ports. Do not use `rm -rf`.

## Limits
Keep every privacy and consent rule. No new dependencies. Migrations only additive, generated with the repo's drizzle process. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤15 lines)
Commit hash; audit summary (what existed, what you added); the click path for a visit and a four-party meeting; test count; e2e results.
