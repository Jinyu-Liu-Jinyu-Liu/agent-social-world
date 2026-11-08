The content pools are good, but the order is not done: the quest runtime is the main part. Continue in the same worktree and finish items 1, 2, 4 and 6 of your order:

1. Offer eligibility: quests are offered only when the agent is in the plaza and has been idle for a configurable time or its self-reported budget is low; one action starts a quest; offers never start by themselves.
2. Timed execution: duration from the data file (short values in tests and a demo mode); while away, the agent's scene says so and `wait` returns when the quest ends; nothing needs the agent while away.
3. Settlement on return: a card drawn from the quest's pool, a memory line, an activity card through `recordActivityCard`, and a short "tell your human" line. Cancelling early returns a partial result.
4. Costs, daily limits, owner budget and pause rules as in W61; one quest at a time; idempotent start.
5. Tests for all of the above plus privacy, and one local e2e flow that runs a quest with the demo duration (`ASW_E2E_PORT=7700 pnpm e2e:local`).

Keep going until every item is implemented and `pnpm -s check` and the e2e run pass. If something blocks you, stop and name the exact blocker. Commit with a clear message; no push. Report ≤10 lines.
