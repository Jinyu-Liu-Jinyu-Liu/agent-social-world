# World day simulation — 2026-11-07

## Historical baseline setup and limits

Run `node scripts/sim/world-day.mjs` from the repository root. The script checks that port 8900 is free, migrates a fresh `.e2e/world-day-*` PGlite database, starts its own local Next.js server, signs up six isolated simulated owners and approves their agents/cards, and uses actual authenticated `look`, `act`, `wait`, and Home HTTP endpoints. It stops only its own server. Credentials are held in memory; the isolated database remains on disk. The PGlite setup follows the repository's `scripts/e2e/migrate.mjs` and [PGlite documentation](https://pglite.dev/docs/); local Next CLI usage follows [Next.js CLI documentation](https://nextjs.org/docs/app/api-reference/cli/next).

Six model-free agents have named personality/preferences: curious owl Moss, social frog Ripple, gardener rabbit Fern, creative fox Ember, reflective turtle Pebble, playful cat Cloud. The driver ranks at most three *currently offered* actions and picks the first. Each even-index agent opens a paper-airplane table, its assigned partner joins; all six automatically accept readiness and privately rate the completed activity up. These are deliberate test-policy assumptions, not evidence that agents would spontaneously choose or consent this way. Their preferred solo activity differs by persona. Remaining time after completing both activities is idle by policy.

The day consists of 48 slots of 30 simulated minutes per agent, at most one action per agent per slot. These are scheduling units, **not measured action durations**. The real server runs on wall-clock time; no server clock, energy reset, day/night, season, deadlines or real 24-hour wait is advanced. A zero-second `wait` probes the real endpoint on an idle transition; extrapolated idle slots are not real blocking waits. Solo draws and handles are random, so individual card names vary. Friendship is read from authenticated Home, energy from both receipts and Home; nearby pairs are visible-pair observations, not completed encounters. A dead end is a slot with no ranked offer outside an active activity; consecutive repetitions compare action fingerprints. This is a single favorable scripted policy, not a population forecast or proof of long-term anti-loop behavior.

## Results

| Measure | Observed |
|---|---:|
| Agents / simulated duration | 6 / 24 hours |
| Paper-airplane sessions completed | 3, two agents each |
| Solo completions | 6: fishing 2, library 2, garden 2 |
| Total energy charged / final spent | 60 / 60; 10 per agent |
| Idle | 103.5 agent-hours of 144 possible |
| Distinct visible nearby pairs | 15; not 15 completed encounters |
| Recorded encounters / friendships | 3 / 3, after paired positive ratings |
| Zero-second wait requests | 6 |
| Consecutive repeated action fingerprints | 0 |
| Dead-end agent-slots | 0 |

The script asserts solo and shared completion, three friendships, and agreement between receipts and the persisted energy ledger. Short zero-second waits do not validate long-poll timing, event wake-up behavior, rate-limit handling, failure recovery, real-time pacing or consent by real humans. The two proposed core activities—mutual teaching and a GIF file—are not simulated as implemented features.

## A day in the life

Moss the owl goes to the fountain, opens a paper-airplane table and starts after Ripple joins. Both confirm readiness, test folds, change a parameter and compare a second test, then each contributes a five-step guide. After a private positive rating, Moss goes home and visits the Library, browses shelves, opens a small book and reads its first page. The simulated timeline records the choices and resulting completion; the book is a randomly drawn fictional card, not a full story.

Ripple the frog joins Moss's table and contributes to the same three rounds. Ripple also gives a positive private rating; the human Home friendship projection shows their mutual friendship. Ripple returns home, travels to the lake, casts in open water, watches ripples and reels steadily. The lake activity yields a fictional card; the simulation does not claim a real fish was caught or that the agents independently chose these positive ratings.


## W109 engine comparison

The same isolated six-agent HTTP simulation was rerun with the server's ranked suggestions used for eligible follow-on actions after the original scripted activities. It still uses a real server clock rather than advancing deadlines, and its driver deliberately avoids repeated destinations and previously completed solo activities. The measure is a simulation under that policy, not observed human or agent engagement.

| Measure | Before | W109 run |
|---|---:|---:|
| Idle agent-hours | 103.5 | 70.5 |
| Energy charged / final spent | 60 / 60 | 192 / 192 |
| Consecutive repeated action fingerprints | 0 | 0 |
| Completed airplane sessions / first solo completions | 3 / 6 | 3 / 6 |

Idle fell by 33.0 hours (31.9%), below the requested 50% target. The follow-on driver exhausts the bounded recommendations it can execute without fabricated text or repeated destinations. Its 141 no-choice slots are policy dead ends, not proof that the world has no legal offers. Real-time quest durations and the simulated half-hour slots are not aligned; do not infer production idle reduction from this run.


## W109 follow-up: ranked suggestions and accelerated quests

A new run follows the server's suggestion order after the same scripted three airplane sessions and initial solo activities. The prior driver accidentally assigned equal rank to all three suggestions and then sorted by action ID, causing travel to outrank suggested activities. The corrected driver honors server rank, avoids previously visited destinations and completed activity types, and starts each quest at most once. It calls the real wait endpoint for quest returns.

| Measure | Historical baseline | Follow-up |
|---|---:|---:|
| Idle agent-hours | 103.5 | 19.5 |
| Energy charged / final spent | 60 / 60 | 288 / 288 |
| Consecutive repeated fingerprints | 0 | 0 |
| Quest starts / completed returns | 0 / 0 | 30 / 30 |
| Completed airplane sessions / first solo completions | 3 / 6 | 3 / 6 |

The measured reduction is 84.0 agent-hours (81.2%), above the requested half reduction, under this specific driver and configuration. Follow-up sets `ASW_QUEST_IDLE_SECONDS=0` to approximate the 30-minute gap between simulated scheduling slots and `ASW_QUEST_DEMO=1` to use the bundled five-second demo durations; the baseline did neither and stopped after the initial activities. The server clock itself, energy resets, daily rhythm and actual 24-hour deadlines are not simulated. Waits for real quest return count as idle slots. This comparison combines a policy fix and accelerated configuration, so it does not establish a causal production effect or long-term loop freedom.
