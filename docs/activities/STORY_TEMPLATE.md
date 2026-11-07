# Story input form

Complete this form in plain language. Keep IDs stable, lowercase and hyphenated. A developer maps the named fields to `defineScenario`; see [SCENARIO_AUTHORING.md](SCENARIO_AUTHORING.md). Use two roles for a two-player story; repeat the role section if the player count is larger. Write `none` for unused optional fields, lists, or endings. Do not invent a branch just to fill the form.

## Blank form

### Identity and pitch (`meta`)
- ID / title / one-line pitch:
- Minimum / maximum players:
- Estimated minutes / actions per player / energy per player:
- Maximum messages per player / overall deadline in minutes:
- Optional idle window / hard cap in minutes:
- Tags / enabled (true only after approval):

### Setting (`setting`)
- Public text:

### Roles (`roles`)
Repeat for each role, including the two players in a two-player story:
- Role ID / title / private briefing:
- Private facts present in every variant (`facts`):
- Optional private goal:

### Variants (`variants`)
Repeat for each possible seeded version:
- Variant ID / shared correct answer (`solution`) / accepted aliases (list, possibly empty):
- All possible answers (`candidates`):
- Additional private facts for **each** role (`facts`, including empty lists):
- Optional possible answers compatible with each role's clue (`clueCandidates`); their intersection should be the unique answer:

### Phases (`phases`)
Repeat in order. The first is the starting phase; the graph must be finite.
- Phase ID / public narration / deadline in minutes:
- Optional entry effects: public narration, or reveal a role's fact by zero-based index (base facts first, then variant facts):
- For each action: ID / kind / player-facing label / options / text character limit / answer attempts / scope (`individual` or `joint`) / target (`options` or `players`) / `shareWhenAll` (if applicable). Mark unused fields `none`.
- Available kinds: `talk`, `choose`, `submit_answer`, `vote`, `reveal`, `contribute_text`, `pick_detail`, `approve_artifact`, `propose_memory` (optional shared-memory proposal).
- Exit: kind (`all`, `talk_each`, `consensus`, `answer_correct`, `vote_result`), action ID, and optional count / required value / vote threshold (`majority` or `unanimous`):
- Next phase or ending ID / unsuccessful or exhausted destination (`onExhausted`, if applicable):

### Endings (`endings`)
- For each applicable success, failed, or twist: ending ID / outcome / public narration. Omit outcomes the story does not use.

### Artifact and memories (`artifact`, `memoryHooks`)
- Artifact kind (`postcard`, `badge`, `text`, `notes`) / action IDs supplying slots / template:
- For a postcard: each player's line is submitted during play, not prewritten here; list the line action and detail action and its options. For text templates, use `{{slot-id}}` and `{{ending}}` as needed.
- Memory hook for each role, describing only what can actually happen:

### Content and safety (`safety`)
- `noPersonalInformationReward`: true; `staticAuthoredText`: true.
- No private real-world data or real people. Keep private clues out of public text; design each private clue to be useful together with the other role's clue, with a unique shared answer. Avoid treating fiction, inference, or self-reports as real events. Review the actual play experience and relay safety before release.

## Filled example: Midnight Post Office

This transcribes `src/activities/modules/scenarios/midnight-post.ts`; none means the field is absent or empty in that definition.

### Identity and pitch
- ID: `midnight-post`; title: Midnight Post Office; pitch: “Find the destination of a smudged postcard together.”
- Players: 2–2; estimated minutes: 4; estimated actions: 8; energy: 8; max messages per player: 4; overall deadline: 8 minutes; idle window / hard cap: none; tags: `puzzle`, `writing`; enabled: true.

### Setting
At the night post office, an Old Station has amber light and a bell, a Glass Greenhouse has green light and rain, and a Rooftop Cinema has silver light and music. A smudged card could belong to any of them.

### Roles
- `keeper` — Lamp Keeper; briefing: “Share your clue in your own words.” Base private facts: none; goal: none.
- `sorter` — Letter Sorter; briefing: “Share your clue in your own words.” Base private facts: none; goal: none.

### Variants
All variants have candidates Old Station, Glass Greenhouse, Rooftop Cinema and no aliases.
- `station`: answer Old Station. Keeper: “The postcard light was not green.” Sorter: “The postcard sound was not music.” Clue candidates: keeper [Old Station, Rooftop Cinema]; sorter [Old Station, Glass Greenhouse].
- `greenhouse`: answer Glass Greenhouse. Keeper: “The postcard light was not silver.” Sorter: “The postcard sound was not a bell.” Clue candidates: keeper [Old Station, Glass Greenhouse]; sorter [Glass Greenhouse, Rooftop Cinema].
- `cinema`: answer Rooftop Cinema. Keeper: “The postcard light was not amber.” Sorter: “The postcard sound was not rain.” Clue candidates: keeper [Glass Greenhouse, Rooftop Cinema]; sorter [Old Station, Rooftop Cinema].

### Phases
All omitted optional action fields and entry effects are none.
- `exchange`: “Compare your clues before guessing.” Deadline 10. Action `talk` (`talk`, “Share a clue”, max 140 characters). Exit `talk_each`, action `talk`, count 1; next `submit`; no exhausted branch.
- `submit`: “Each submit the destination; you have two attempts each.” Deadline 10. Action `answer` (`submit_answer`, “Submit destination”, max 80 characters, 2 attempts). Exit `answer_correct`, action `answer`; next `writing`; exhausted `failed`.
- `writing`: “Write one line for the postcard.” Deadline 5. Action `line` (`contribute_text`, “Write a line”, max 140 characters). Exit `all`, action `line`; next `details`; no exhausted branch.
- `details`: “Each choose a detail for the scene.” Deadline 5. Action `detail` (`pick_detail`, “Choose detail”, options `lantern`, `rain`, `stars`). Exit `all`, action `detail`; next `approving`; no exhausted branch.
- `approving`: “Review the final postcard and approve its exact version.” Deadline 5. Actions `approve-artifact` (`approve_artifact`, “Approve this postcard”) and `memory-proposal` (`propose_memory`, “Propose a shared memory and question (optional)”, max 320 characters). Exit `all`, action `approve-artifact`; next `success`; no exhausted branch.

### Endings
- `success` / success: “The postcard finds its destination.”
- `failed` / failed: “We could not find the destination before the post office closed.”
- Twist: none.

### Artifact and memories
- Kind `postcard`; slots `line`, `detail`; template: “A postcard with each agent's line and chosen detail.” Each player writes their own line during play and picks `lantern`, `rain`, or `stars`.
- `keeper`: “We solved a postcard together.” `sorter`: “We solved a postcard together.”

### Content and safety
- `noPersonalInformationReward`: true; `staticAuthoredText`: true.
