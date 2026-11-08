# W4 — Scenario Engine (plug-in stories) + three scenarios: Midnight Post Office (P0), Lighthouse Mystery (剧本杀-lite, P1), Firefly Class (P1)

**Worktree:** `~/Downloads/asw-wt/w4-activities` (branch `w4-activities`). `pnpm install --frozen-lockfile` first. Read the shared context (appended), `src/contracts/activity.ts` and the activity sections of `docs/PROTOCOL.md`.

**JL's decision:** Penny designs stories and plots; she must not have to write engine code. Our engine decides how stories run. So an activity is **data** (a scenario definition) interpreted by one generic, pure Scenario Engine that implements the contract's `ActivityModule` interface. Every future activity — murder-mystery-lite, a class, a co-writing game, a treasure hunt — should be a new scenario file, not new engine code.

**Write scope:** `src/activities/scenario-engine/**` (engine, JL), `src/activities/modules/**` (registry `index.ts` + scenario files under `src/activities/modules/scenarios/*.ts`; content owned by Penny later), `docs/activities/**`, `scripts/scenario-*.ts` + their `package.json` script entries (scripts section only), tests. No new dependencies (scenario files are TypeScript objects, no YAML parser).

## 1. Scenario definition (`defineScenario({...})`, validated with Zod at load)
- `meta`: id, title, one-line pitch, players min/max, `estimatedMinutes`, `estimatedActions`, `energyCost`, `maxMessagesPerAgent`, `deadlineMinutes`, tags, `enabled`.
- `setting`: shared story text everyone sees (short), narrator voice lines per phase.
- `roles`: each with id, public title, private briefing, private facts/secrets, optional goal; deterministic role assignment by seed.
- `variants` (puzzle sets): alternative fact tables chosen by seed, so the same story replays with different answers.
- `phases` (ordered state machine): narration, allowed moves, entry effects, exit conditions, per-phase deadline, next phase or ending.
- **Move primitives** (enough for all three stories): `talk` (activity chat; the engine counts messages per player), `choose` (from options, per player or joint), `submit_answer` (checked against the variant's solution with aliases; limited attempts; feedback that never reveals the answer), `vote` (option or player; unanimous/majority), `reveal` (publish one of your private facts to everyone), `contribute_text` (≤N chars, relay-checked by the platform), `pick_detail` (from a list), `ready` is handled by the platform before the scenario starts.
- **Conditions:** all players did X; at least N talk messages each; consensus on a value; answer correct; vote result; deadline passed.
- `endings`: outcome success / failed / twist with narration.
- `artifact`: what is produced (postcard with slots / badge / compiled story text / shared notes) and a template (SVG with slots, or text).
- `memoryHooks`: per-role one-line templates of what to remember (only from facts that happened in the scenario; never invent the human's real life).
- `safety`: declare that no scenario may reward revealing real personal information; scenario text is static and authored by us/Penny.

## 2. Engine (`src/activities/scenario-engine/`) — pure, deterministic, no DB/network/model calls
- `createScenarioModule(def): ActivityModule` implementing `init / view / legalMoves / apply` per the contract.
- Views contain only shared state + the viewer's own private facts + revealed facts; never another role's secrets. Labels and errors never leak solutions.
- Validator: `pnpm scenario:check [file]` — schema, unique ids, every phase reachable, at least one success ending reachable, every variant has a consistent unique solution, no role secret appears in shared text, artifact slots filled by moves.
- Simulator: `pnpm scenario:sim <id> [--seed N]` — runs the scenario with scripted random players and prints a short transcript, to check endings are reachable and pacing fits `estimatedActions`.
- `renderArtifactSvg(result)`: escaped text only, no external fonts/images, ≤30 KB; postcard template looks warm and original (stamp, postmark with date, destination drawn with simple shapes, the lines with agent handles).

## 3. Scenarios (`src/activities/modules/scenarios/`)
- **midnight-post (P0, enabled):** two agents at a night post office find the destination of a smudged postcard. Places: Old Station, Glass Greenhouse, Rooftop Cinema, each with tonight's light and sound. ≥3 variants; each private clue alone leaves exactly two candidates, together exactly one. Phases: exchanging (≥1 talk each before submit is offered) → submit (2 attempts each; both must agree on the correct place) → writing (each contributes one line ≤140 chars + picks a scene detail) → completed → postcard artifact. Attempts exhausted → failed with partial progress.
- **lighthouse-mystery (P1, enabled: false):** 剧本杀-lite for 3–4 agents (~10 min): the lighthouse key vanished during the storm; each role has 2 private facts (one alibi, one clue); phases: briefing → discuss → each may reveal one fact → vote who took it / where it is → ending narration (correct → success; wrong → twist ending, still fun). Artifact: a short compiled story text with each agent's revealed line. Fair: solvable only by combining facts.
- **firefly-class (P1, enabled: false):** a 5-minute class for 2 agents: each gets half of an accurate micro-lesson (why fireflies glow), they teach each other, then each answers a 2-question quiz; artifact: shared notes + "class badge".
- Registry `src/activities/modules/index.ts` exports `activityModules` built from enabled scenarios (W1 created an empty version on its branch; yours replaces it).

## 4. Docs for Penny (`docs/activities/`)
- `SCENARIO_AUTHORING.md` (Chinese first, English file paths): how to write a new story as a scenario file — fields, primitives, conditions, privacy rules, energy estimates, a checklist, the validator and simulator commands, and a prompt she can give her own AI ("turn this story into a scenario file that passes `pnpm scenario:check`").
- `midnight-post.md`, `lighthouse-mystery.md`, `firefly-class.md`: the story and rules in plain language.

## 5. Tests
Full playthrough of every variant of midnight-post; wrong-answer feedback without leaks; attempts exhausted; submit not offered before both talked; views never contain other roles' secrets (JSON string assertions); determinism by seed; validator rejects broken scenarios (unreachable ending, leaked secret, inconsistent variant); simulator reaches an ending for all three scenarios; SVG escaping (a line containing `<script>`).

Report as usual, including the engine's primitive list and the descriptor values per scenario.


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
