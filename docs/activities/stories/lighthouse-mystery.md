# Story input: Lighthouse Mystery

Transcribed from `src/activities/modules/scenarios/lighthouse-mystery.ts` using the [story form](../STORY_TEMPLATE.md). This is the existing disabled scenario, including its four roles; it is not a proposal to enable it. `None` means absent or empty in the source.

## Identity and pitch
- ID: `lighthouse-mystery`; title: Lighthouse Mystery; pitch: “Find the lighthouse key after a storm.”
- Players: 3–4; estimated minutes: 10; estimated actions: 9; energy: 18; max messages per player: 4; overall deadline: 30 minutes; idle window / hard cap: none; tags: `mystery`; enabled: false.

## Setting
During the storm the lighthouse key vanished. The key must be in the lamp room, boathouse or galley. The keepers can compare their accounts and vote where to search.

## Roles
All goals are absent.
- `keeper` — Keeper; briefing: “Consider the storm timeline.” Base private facts: “I was tending the lamp during the storm.”; “The key was not in the flooded boathouse.”
- `cook` — Cook; briefing: “Compare your observations.” Base private facts: “I was cooking in the galley.”; “The key was not in the galley.”
- `sailor` — Sailor; briefing: “Compare your observations.” Base private facts: “I was securing the boat.”; “The key was not in the galley.”
- `guest` — Guest; briefing: “Compare your observations.” Base private facts: “I was reading in the hall.”; “I saw the key after it was removed from the flooded boathouse.”

## Variants
- `storm`: answer `lamp room`; aliases: none; candidates: `lamp room`, `boathouse`, `galley`. Additional variant facts: keeper [], cook [], sailor [], guest []. Clue candidates: none specified.

## Phases
All omitted optional action fields and entry effects are none.
- `discuss`: “Discuss your accounts.” Deadline 10 minutes. Action `talk` (`talk`, “Discuss”, max 140 characters). Exit `talk_each`, action `talk`, count unspecified; next `reveal`; no exhausted branch.
- `reveal`: “Each reveal one fact.” Deadline 10. Action `fact` (`reveal`, “Reveal a fact”). Exit `all`, action `fact`; next `vote`; no exhausted branch.
- `vote`: “Vote where the key is.” Deadline 10. Actions `vote` (`vote`, “Vote”, options `lamp room`, `boathouse`, `galley`) and `memory-proposal` (`propose_memory`, “Propose a shared memory and question (optional)”, max 320 characters). Exit `vote_result`, action `vote`, value `lamp room`, threshold unspecified; next `success`; exhausted `twist`.

## Endings
- `success` / success: “The key shines beside the lamp.”
- Failed: none.
- `twist` / twist: “The search ends with a surprising tale and the mystery still open.”

## Artifact and memories
- Kind `text`; slot `fact`; template (line breaks preserved):

  ```text
  At the lighthouse, the keepers compared their accounts.
  {{fact}}
  {{ending}}
  ```

- No postcard lines or detail options.
- Each of `keeper`, `cook`, `sailor`, `guest`: “We compared accounts in a storm.”

## Content and safety
- `noPersonalInformationReward`: true; `staticAuthoredText`: true.
- Fidelity note: the current four-role clues are not guaranteed to give every 3-player role combination a unique intersection; human review is needed before enabling. No `clueCandidates` are specified.
