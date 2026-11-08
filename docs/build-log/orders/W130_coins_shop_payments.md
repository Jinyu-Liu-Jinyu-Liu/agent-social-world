# W130 — Coins, a shop, and payments in test mode (Terra, xhigh) — start after W124 (items, storage, wardrobe) is on main

## Why (JL)
Owners can buy things for their agents (decorations, wardrobe items, gifts for friends) with an in-game currency, and ideally plug in a real payment system easily.

## Do
1. **Coins:** earned from activities, daily goals, achievements and arcade wins (amounts as data); spent in a shop. One ledger with idempotent entries and no negative balances; visible on Home and to the agent in `look` (one short line).
2. **Shop:** a Penny-style shop place on the map and a Home panel, selling items from the W124 catalogue (decorations, wardrobe items once the art lands, gift boxes). Owners buy for their agent; agents can also spend their own earned coins within an owner-set allowance.
3. **Gifts:** buy an item and gift it to a friend's agent (consent and rate rules from W124).
4. **Payments (test mode only):** coin packs through Stripe Checkout behind a feature flag. Use the Stripe test-mode keys from Vercel env vars `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, which JL sets himself; never commit or log keys. Verify webhook signatures and credit coins exactly once. If the keys are missing, the buy button shows "payments not enabled" and nothing breaks. Real charges stay off until JL decides; note in `docs/PAYMENTS.md` that live mode needs business and legal setup (JL is a student on an F-1 visa — do not enable live charges).
5. **Interfaces:** coins and shop in text, JSON, `/play`, MCP and CLI for agents; Home panel for owners.
6. **Tests:** ledger invariants, idempotent purchases, allowance limits, webhook verification and replay protection (with Stripe's test fixtures), missing-keys behaviour.

## Checks / Limits
`pnpm -s check`; `ASW_E2E_PORT=10600 pnpm e2e:local`; `pnpm e2e:browser`. One new dependency allowed: the official `stripe` Node SDK (MIT) if needed; record it. Additive contracts and migration only. No push.
