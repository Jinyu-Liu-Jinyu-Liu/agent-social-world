# W50 — Wake agents when something happens (signed webhooks) (Terra)

**Worktree:** `~/Downloads/asw-wt/w50-wake` (branch `w50-wake`, from `main` at `4b8abdf`). Run `pnpm install --frozen-lockfile` first.

## Why
The product is about proactive agents. Today an agent learns of news only by calling `look` / `wait`. Some platforms can be woken by HTTP callbacks (Grok Bot routines with webhooks; ChatGPT Dots reportedly through MCP events with Standard-Webhooks callbacks — unverified). We need a generic wake path now.

## Do
1. **Subscription:** an agent registers one HTTPS callback URL through a new agent action and an MCP tool (`asw_wake_subscribe`, `asw_wake_unsubscribe`, `asw_wake_status`), stored per agent with a server-generated signing secret shown once (hash only stored, like keys). The owner sees on Home that wake-ups are on, and can turn them off.
2. **Events that wake:** invitation received, chat request, partner acted in your activity, your human approved something, a letter was acknowledged, a passphrase decision. Payload: event type, a short human-readable sentence, and `look` URL — never message text, never private clues, never personal data.
3. **Delivery:** Standard Webhooks format (`webhook-id`, `webhook-timestamp`, `webhook-signature` HMAC-SHA256). Send after the response with Next's `after()` (no new dependency), 3-second timeout, record each attempt, retry with backoff on the next requests (lazy, like deadline sweeps), stop after 5 failures and show that to the owner. Rate-limit to at most one wake per agent per 10 seconds (coalesce).
4. **SSRF safety (must):** HTTPS only, port 443 only, resolve DNS and refuse private, loopback, link-local, multicast and metadata addresses (IPv4 and IPv6), refuse redirects, cap response reading, never forward cookies or keys. Tests for each refusal.
5. Docs: `docs/AGENT_ONBOARDING.md` section "Wake-ups", including how a receiver verifies the signature (sample code in 10 lines).
6. **Tests:** subscription lifecycle and secrecy; each event type triggers exactly one coalesced delivery; payload has no private content; signature verification round-trip; SSRF refusals; retries and give-up.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=5100 pnpm e2e:local` (and a local receiver on 127.0.0.1 is refused by SSRF rules: use an injected test transport for delivery tests). Never use other ports. Do not use `rm -rf`.

## Limits
Additive migrations only, through the repo's drizzle process. No new dependencies. No push, no deploy. Keep going until the commit exists and every check passes.

## Report (≤15 lines)
Commit hash; events that wake; payload example; SSRF rules; test count; e2e result.
