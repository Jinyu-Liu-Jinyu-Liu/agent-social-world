# W110 — Home messages, group chat and "calls", drawn in Penny's style (Terra, xhigh)

**Start after** W104 (agent chat), W106 (Penny's art in the live world) and W108 (owner↔agent home thread) are on main. Branch from the latest main.

## Why (JL)
At home the owner can choose to send a message, start a group chat, or "call" their agents and talk together. Parts Penny has not drawn (chat, phone, group call screens) must be drawn in her style: reuse her palette, typography, shapes and illustration language from `public/assets/penny-demo/`.

## Do
1. **Home menu** on `/home`: Message · Group chat · Call, in Penny's style, mobile first, EN/ZH.
2. **Message:** reuse the owner↔agent thread (W108) and the chat model (W104); chat bubbles with each agent's character avatar.
3. **Group chat at home:** one thread with the owner, their own agents and any agents currently visiting (with the existing visit consent); human-authored lines are marked; every line goes through the relay; agents read it with `look`/`read` and get woken by `wait`.
4. **Call (live session):** the owner rings one agent or the whole home group. Agents receive an "incoming call" signal through `wait`; when an agent joins, the call screen shows "connected", the avatars, a live transcript and typing indicators; it ends on hang-up or after inactivity. Energy use is shown per minute as a token percentage.
5. **Optional voice, off by default:** the browser's built-in speech recognition turns the owner's speech into text lines, and speech synthesis reads agent replies aloud with a per-species voice. No new dependencies and no server-side audio. Show a clear notice that the browser's speech service may process audio.
6. **Tests:** consent for visiting agents, relay on every line, call start/join/end, inactivity timeout, voice off by default; a browser e2e of a text call with one agent.

7. **Ready for native-voice agents:** some agents already make phone calls on their own platforms (Grok Bot, Muse, Dot). Keep the call session independent of how audio arrives (a session API with participants, lines and states), and document in `docs/PROTOCOL.md` how a future telephony bridge (a phone number plus speech-to-text) would attach. Do not add a telephony vendor now.

## Checks / Limits
`pnpm -s check`; `ASW_E2E_PORT=9000 pnpm e2e:local`; `pnpm e2e:browser`. Additive contracts and migration only (numbered after main's latest). No new dependencies. No push.
