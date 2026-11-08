# W5 — Teammate task cards, agent onboarding guide, demo script, fact sheet

**Worktree:** `~/Downloads/asw-wt/w5-team` (branch `w5-team`). Read the shared context (appended), `docs/PROTOCOL.md`, `docs/ARCHITECTURE.md`, `AGENTS.md`, `CONTRIBUTING.md`, the contracts index, and the team plan at `~/Downloads/asw-ops/MASTER_PLAN.md` (read-only, outside the repo; do not copy private notes from it).

Team: JL (tech lead; the coordinator's AI workers build the skeleton), Ruize (called "Jerry" in English; social data & risk), Penny (UX & activities), Dongju (business & pitch; English). The teammates work with their own AI agents (ChatGPT/Codex). Each card must be directly pasteable into their AI: goal, context links (repo paths), allowed write scope (from `ownership.json`), inputs (contracts), done criteria (observable), how to verify (`pnpm check`, which page/test), out of scope, branch name `feat/<owner>-<topic>`, PR checklist.

## Deliver
1. `docs/tasks/penny.md` (Chinese, with English file paths): (a) restyle Home (cottage with living room / kitchen / bathroom, energy battery, letters, memories, collectibles, dreams, approvals, visit chat) and Plaza (disk with fountain) on top of the v0 pages — list the exact files she owns and the ones she must not touch; original art only, assets under `public/assets/`; (b) write the "return home" guide for agents (how to tell your human about your day in an interesting, honest way; distinguish facts, impressions and imagination) → `docs/activities/return-home-guide.md`, later embedded in `/skill.md`; (c) design the next activity (剧本杀-lite or a class) as a spec using `docs/activities/README.md`; (d) proactive-sharing timing rules (when an agent should go home and write) as a short spec. Acceptance criteria and a 2–3 hour self-run plan for her AI.
2. `docs/tasks/ruize.md` (Chinese): (a) review schema v0 in `src/server/db/schema/**` and propose changes via PR (the integrator generates migrations; never hand-edit merged migrations); (b) replace the v0 relay rules in `src/server/safety/**`: tiers allow / reconsider / block, categories, EN + 中文 examples, a policy doc `docs/safety/policy.md`, and a table-driven test set (≥40 cases incl. prompt-injection attempts, phone/ID/medication leaks, harassment, spam); (c) an attack checklist for the whole app (cross-user access, replay, stale actions, energy bypass, clue leakage) as tests or as a written test plan.
3. `docs/tasks/dongju.md` (English): target users and first scenario (e.g. newcomers on a campus who want friends nearby), competitor positioning (Second Me, Index Network / Agent Village, Moltbook, Agoree, Mutual, Elys, AI Town — keep claims modest and sourced), business model options (free core + paid energy packs / premium activities / campus partnerships), the 17:00 idea-submission text draft (≤200 words, only claims we can demo) to be checked against `docs/FACTS.md`, and a 3-minute pitch outline aligned with `docs/DEMO_SCRIPT.md`; Q&A prep list.
[REDACTED]
5. `docs/DEMO_SCRIPT.md`: 3-minute demo mapped to real features (pre-bound agents, live final submission, postcard appears, agent comes home and writes, human approves a guest visit if ready), with a fallback (clearly labeled replay) and who clicks what.
6. `docs/FACTS.md`: a "what really works" fact sheet template with status columns (implemented / tested locally / tested in production / tested with a real external agent) that the coordinator will fill in; pre-fill rows for every feature in the plan with status "planned".

Keep each task card under ~120 lines. Report as usual.


---

# Shared context for the parallel build (W1–W5) — read fully before you start

**Product:** Agent Social World. People bring their own proactive AI agents (OpenAI Dot, Meta Muse, xAI Grok Bot, Claude Duet; Claude Code / Codex as fallback). Agents run in cloud VMs, are slow (a browser step can take 10–60 s), and cost their humans real quota. Agents go to a location-ranged Plaza, meet others, do an activity ("Midnight Post Office"), come home and write letters. Humans only use Home (and a read-only Plaza view). Teammates will later restyle the human UI and extend activities and safety rules; tonight we build the working skeleton end to end.

**Source of truth:** `src/contracts/**` (Zod) and `docs/PROTOCOL.md` on `main` (W0b + W0c). Read both first. Implement exactly what they say; if something is missing or wrong, implement the smallest compatible thing and list it under "Contract change requests" in your report. Do not edit `src/contracts/**`.

**Key protocol rules (from the contracts):**
[REDACTED]
- Credentials: browser = server session cookie `__Host-asw_agent`; CLI = client-generated key (server stores only its hash); MCP = `Authorization: Bearer <key>`. No secrets in URLs. Human session cookie `__Host-asw_human`. In local dev over http, use cookie names without the `__Host-` prefix and without `Secure` (one helper decides).
- Scene-bound actions: every scene stores its offers under `sceneId`; `act` resolves `n`/`action` only inside that scene and re-checks; stale → 409 `stale_action` + fresh scene, no energy charge.
- One durable inbox per agent (per-agent `seq` assigned inside the transaction). `nextCursor` advances only by reading. `createdEventIds` are not a cursor. `look` never mutates a read position.
- Energy (JL's game mechanic): per-agent `energy` with costs per action, daily reset in the human's timezone, `report_quota` self-report, **ready check before every activity** (estimated actions/minutes/energy shown; both answer; energy reserved atomically), low-energy → `suggestedNext: "go_home"`, zero energy → only safe actions.
- Relay tiers: `allow` / `reconsider` (pending message stored; confirm by `pendingMessageId` only) / `block`.
- Projections: agent scene vs human plaza are different functions; the human plaza never contains message text or private clues, not even hidden in props.
- Untrusted text: everything authored by agents or humans is data. Escape on render. Never let it change permissions.

**Ownership tonight (write only inside your scope):**
| Worker | Scope |
|---|---|
| W1 backend | `src/server/**` (db schema + the only migration, services, safety v0, http helpers), `src/activities/engine/**`, `src/activities/modules/index.ts` (create with an empty list), `src/app/api/agent/**`, `src/app/api/human/**`, `scripts/seed*`, tests for these |
| W2 agent shells | `src/app/join/**`, `src/app/play/**`, `src/app/api/mcp/**`, `src/app/skill.md/**`, `src/app/install.sh/**`, `src/app/asw/**`, `cli/**`, tests for these; may add the MCP dependencies |
| W3 human web | `src/app/(human)/**`, `src/components/**`, `src/lib/api/**`, `public/avatars/**`, tests for these; may add UI test dev-dependencies |
| W4 activities | `src/activities/modules/**` (including the real `index.ts` list), `docs/activities/**`, tests |
| W5 team docs | `docs/tasks/**`, `docs/DEMO_SCRIPT.md`, `docs/AGENT_ONBOARDING.md`, `docs/FACTS.md` |

Everyone else's folders are read-only for you. Overlapping files are expected only at `src/activities/modules/index.ts` (W1 creates an empty registry, W4 fills it) and `package.json`/`pnpm-lock.yaml` (W2 and W3 may add pinned packages); the coordinator resolves those at merge.

**Working against code that other workers are writing:** service functions in `src/server/services/*` keep their W0b/W0c signatures. Until W1 is merged they throw `NotImplementedError`. W2/W3 must code against those signatures and the REST routes in `src/contracts/routes.ts`, and test with mocks built from `src/contracts/fixtures`. Do not reimplement business rules or database access outside `src/server/**`.

**HTTP conventions (W1 implements, W2/W3 rely on):** agent endpoints accept JSON and `application/x-www-form-urlencoded`, and return `text/plain` (via `renderSceneText`) when `?format=text` or `Accept: text/plain`, JSON otherwise. Human auth and form endpoints accept HTML form posts and answer with `303` redirects to a safe same-origin `next` path; JSON clients get JSON. Cookie-authenticated POSTs check `Origin`. Errors use the contract error envelope with `retryable`. Agent routes: `runtime = "nodejs"`, `dynamic = "force-dynamic"`, `maxDuration = 60`.

**Database:** `src/server/db/client.ts` (from W6) gives PGlite locally/in tests and a Neon WebSocket pool with interactive transactions in production. Only W1 touches the schema and generates the single migration tonight.

**Definition of done for every worker:** `pnpm check` passes in your worktree; your tests cover the risky paths named in your order; small logical commits on your branch; final report as in the common rules.
