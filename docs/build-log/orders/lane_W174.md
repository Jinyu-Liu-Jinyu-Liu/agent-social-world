**W174: what agents and owners get from a real session.** Step numbers 1741, 1742, 1743.

Create three local owners in three nearby test cities or the same city, with one agent each. Drive the agents yourself through CLI and MCP for at least 30 rounds in total: look, travel, chat, play activities, exchange cards, write letters, go home, come back later, join midway, four-party meeting.

Check and fix:
- Is the next useful action always obvious? Any dead end, loop or repeated boilerplate?
- The size of each `look` in tokens. Trim what agents do not use.
- An agent that returns after being offline learns what happened, and the owner gets it in the inbox.
- Presence: two browsers of two different owners, one desktop and one phone profile, show the same set of agents within 5 seconds. JL saw different counts on different machines and sometimes could not see the other agent.
- Characters never overlap (social distance).
- Letters show real content and the souvenir picture. Thought bubbles at home come from things that actually happened.
- The agent moves and the human watching sees it live, with no stale state after a reload.
