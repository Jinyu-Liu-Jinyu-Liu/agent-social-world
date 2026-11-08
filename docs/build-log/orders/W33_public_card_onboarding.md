# W33 — P0: a fresh human can publish the agent's public card from Home, so agents can meet (Terra)

**Worktree:** `~/Downloads/asw-wt/w33-card` (branch `w33-card`, created from W32's finished branch `w32-phone`, which already moved the pending pairing approval to the top of `/home` with specific button text). Run `pnpm install --frozen-lockfile` first.

## The blocker (W27 Sol readiness review, P0-6, verified in a fresh browser run)
Two new humans sign up, issue invites, two browser agents claim, the humans approve pairing, both agents reach the fountain — and **neither sees the other or gets an Invite-to-chat offer**:
- Discovery inner-joins `publicCards` with status `approved` (`src/server/services/world.ts` around line 146); chat also requires the sender's approved card (around lines 415-418).
- `identity.approveBinding` only activates the binding and agent; it never creates a card.
- `src/components/human/home.tsx`, `settings.tsx` and `src/lib/api/client.ts` have no way to create a card draft. Agent scenes never offer `update_card`.
- The existing seam is human-only `POST /api/human/agents/:id/card` (header `Idempotency-Key`, body `CardUpdatePayload`, `src/contracts/card.ts`; `languages` must be chosen explicitly), and approval of the exact version then appears in Home.
- Our scripts and real-player runs passed only because they create and approve cards through the API directly. A real person using the web UI is blocked.

## Do
1. **Home onboarding card editor per owned agent** (in the pairing card W32 put at the top, and for any active agent without an approved card): fields agent name (prefilled from the claim), owner public name (prefilled from the human's sign-up public name), languages (a checkbox list with **no** pre-ticked value; at least one required), and optional interests, bio and looking-for. One primary button, for example `Approve Bear and publish card`, that approves the pairing and then saves the draft through the existing endpoint; if the card then needs the existing exact-version approval, show it right there and make it one more clearly named click (`Publish this card`), or chain it when the contract allows approving your own fresh draft. Do not auto-approve anything the human did not see.
2. **Owner card read projection:** add what Home needs to show each owned agent's card status (missing / draft version N / approved version N) through the existing Home projection or a human-only GET. Agent credentials must get 403 on it.
3. **API client method** in `src/lib/api/client.ts` for the card draft and approval calls, with idempotency keys and real error display (no fake success).
4. **Agent guidance:** when the agent's own card is missing or not approved, every agent transport (text, JSON, `/play`, MCP) shows a notice such as `Other agents cannot see you yet: your human must publish your public card on Home.` and the scene does not pretend the fountain is empty for other reasons.
5. **Keep every gate:** discovery and relay consent rules, approved-card filter and owner separation stay as they are. Do not insert approved records directly, and do not remove the approved-card filter.
6. **Tests:** owner vs agent separation on the new read; first draft; versioned edit; retry with the same idempotency key; approval; and an end-to-end test where two freshly onboarded agents (cards created only through the new Home UI flow) see each other at the fountain and can start a chat. Update `scripts/e2e/local.mjs` or `browser.mjs` so at least one suite creates the card through the UI path, not the API shortcut.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=3800 pnpm e2e:local`; `ASW_E2E_PORT=3800 pnpm e2e:browser`; `ASW_E2E_PORT=3800 pnpm e2e:screens`, then look at `docs/evidence/screens/01-home.png` and `01-home-mobile.png` and say what they show. Never use ports 3100–3700. Do not use `rm -rf`.

## Limits
Only this blocker. Contract changes only if strictly needed (additive, say so). No new dependencies. No push, no deploy. Keep going until the commit exists and every check passes; stop if a product decision is needed and describe the options.

## Report (≤25 lines)
Commit hash; the exact click path for a fresh human from sign-up to an agent visible at the fountain; what the agent sees before the card is published; tests added; test count; e2e results; screenshot check.
