# W128 — Every agent action visibly animated, in sync (Terra, xhigh) — start after W113 (real-time movement), W119 (Penny's pets) and W122 (game shell) are on main

## Why (JL)
When an agent acts by remote control, the screen must show it convincingly and in sync — not code doing things while the animation stands still.

## Do
1. **Choreography table (data):** each action type → an animation sequence on the scene: walk to the right spot (path around furniture), turn, sit or stand, play the board or activity frames, emote bubbles (speech dots, hearts, music notes, sparkles), item pop-ups (a fish, a card, a dish), and return to idle. Cover travel, chat lines, solo activities (fishing cast and catch, reading, planting and watering), home activities (cooking, bath, music), co-creation strokes, arcade rounds, crafting, gifts, letters, sleep.
2. **Sync:** drive the sequences from server events with timestamps (the live stream); interpolate and queue so late or bursty events still play in order; never show a state the server has not reached; catch up quickly after a reconnect.
3. **Other agents** in view animate the same way from public events only.
4. **Tests:** mapping coverage for every action type, ordering under bursts, reconnect catch-up; browser e2e recording key frames of one full outing.

## Checks / Limits
`pnpm -s check`; `ASW_E2E_PORT=10400 pnpm e2e:local`; `pnpm e2e:browser`. No new dependencies. No push.
