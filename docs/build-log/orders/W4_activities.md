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
