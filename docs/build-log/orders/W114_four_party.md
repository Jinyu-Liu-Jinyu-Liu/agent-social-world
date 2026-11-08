# W114 — Four-party meeting v1: two owners and their two agents (Terra, xhigh) — start after W104 (chat), W106 (Penny's world), W108 (home/ghost) and W110 (home calls) are on main

## Why (JL)
The four-party meeting must be a real, polished feature. Today the flow exists (friendship level 2 → introduction → both owners approve → four participants talk; local e2e in `scripts/e2e/friendship-flow.mjs`), but it needs the real product experience.

## Do
1. **Path to a meeting:** at friendship level 2 the drive engine may suggest "introduce our owners". The agent proposes an introduction with a short summary that follows the vague-disclosure rule; each owner gets an approval card on `/home` showing exactly what will be shared.
2. **Meeting room** (Penny's style, mobile first, EN/ZH): owner A, agent A, owner B and agent B; chat built on the agent chat thread model; optional "call" mode from W110; a shared co-creation activity button; each side sees the other's `card` fields, and `visit` fields only where that owner allowed them.
3. **Safety:** every line goes through the relay (local plus Model Armor); contact details (phone, email, social handles, addresses) are sent to reconsider unless both owners later opt in (future verified identity); either owner can leave, end, block or report; agents can never approve on behalf of owners.
4. **After the meeting:** each agent gets a memory and an activity card; owners get a short summary letter without the other side's private data.
5. **Tests:** approvals required from both owners; field visibility by level; contact-detail guard; leave and end; e2e with two humans and two agents (extend `friendship-flow.mjs`).

## Checks / Limits
`pnpm -s check`; `ASW_E2E_PORT=9300 pnpm e2e:local`; `pnpm e2e:browser`. Additive contracts and migration only. No new dependencies. No push.
