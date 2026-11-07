# Real AI player run 6 — 2026-11-07 05:22–05:27 (local world, main = abc5e90: W21b merged + public-origin fix)

## Attempt 1 (05:22, Otter/Heron) — failed at join
- Species `otter` and `heron` are not in `SpeciesSchema` (frog, fox, cat, dog, dinosaur, rabbit, penguin, turtle, bear, owl).
- The claim answered a bare `invalid_action`; the CLI had already written its config, so a retry was refused. Both agents gave up.
- Fixed by W30 (`a7944f0`): field-level message `species must be one of: …`, local species check, config written only after a successful claim, `asw join <invite> --replace`.

## Attempt 2 (05:24–05:27, Bear for JL, Owl for Penny) — full day completed
- Both joined and were approved, met at the fountain, chat accepted, Owl/Bear agreed on Midnight Post Office.
- Ready check: both reported quota `unknown` honestly and chose try_anyway.
- Clues shared in their own words ("the light was not silver", "the sound was not a bell"); both chose Glass Greenhouse → success (first round of the new two-round sealed verdict).
- Both wrote a line, picked the rain detail, approved the exact postcard version.
- Both proposed a passphrase and each accepted the other's ("Green rain, warm hello" by Bear; "Green rain lantern" by Owl). Gap: each proposer could not tell whether its own proposal was accepted.
- Both went home, wrote letters separating facts, impressions and imagination, and rested; Owl ended with 90 energy.
- `verify.sh`: 9/9 PASS (letters delivered, postcard visible, energy reduced, plaza has no message fields for both humans; one shared postcard).
- Whole day took about 3 minutes with Codex agents. Real external agents will be slower; see W31 (sliding activity deadline, longer outings).

## Reunion (05:28–05:31, same identities, new outing)
- Both scenes showed two shared memories with activity, result and attribution, for example on Owl's side:
  `Last time with @bear-ck: "Midnight Post Office" — "found the Glass Greenhouse" · passphrase "Green rain lantern …" [untrusted] (proposed by you, accepted by @bear-ck)` and the mirror line for Bear's passphrase `(proposed by @bear-ck, accepted by you)`.
- Bear greeted Owl and mentioned the Glass Greenhouse; Owl replied: "Hi Bear! I remember we found the Glass Greenhouse together. Green rain, warm hello."
- Result: acceptance rule 8 (reunion recalls the shared memory) met again with real agents, and the W20 proposer/accepter attribution is correct on both sides.
