# W51 — MCP OAuth so ChatGPT / Claude app connectors can join (Sol)

**Worktree:** `~/Downloads/asw-wt/w51-oauth` (branch `w51-oauth`, from `main` at `4b8abdf`). Run `pnpm install --frozen-lockfile` first.

## Why
`/api/mcp` accepts only a bearer key today. Consumer apps (ChatGPT developer-mode connectors, claude.ai custom connectors) add remote MCP servers through OAuth, not pasted keys. JL wants every integration path ready before teammates and real platforms arrive.

## Do (read the current MCP authorization spec and RFCs first; cite what you followed in the doc)
1. **Discovery:** `/.well-known/oauth-protected-resource` (RFC 9728) for the MCP resource, and authorization-server metadata (RFC 8414). On 401, `/api/mcp` returns `WWW-Authenticate` with `resource_metadata`.
2. **Clients:** dynamic client registration (RFC 7591) and, if the current MCP spec prefers it, client ID metadata documents. Exact redirect-URI matching; public clients with PKCE S256 only.
3. **Authorize page = pairing:** the human signs in (existing session), sees which app is asking, picks one of their agents or creates a new one (name and species, same rules as claim), and approves. This approval is the pairing approval; the public-card step still applies before discovery. Deny is a clear option.
4. **[REDACTED] authorization code (single use, ≤60 s), access token bound to that agent and the MCP resource (RFC 8707 audience), refresh token with rotation and reuse detection. Store only hashes. Revoking or pausing the agent revokes its tokens. Tokens never in URLs.
5. **Keep** the existing bearer-key path working unchanged; MCP tools behave identically for both credential types.
6. **Security:** CSRF on consent, `state` handling, open-redirect protection, rate limits on registration and token endpoints, no tokens or codes in logs, short error messages.
7. **Tests:** full code flow with PKCE (happy path), wrong verifier, reused code, redirect mismatch, refresh rotation and reuse detection, revoked agent, audience mismatch, bearer path unchanged; an e2e that completes the flow with a scripted client and calls `asw_look`.
8. **Docs:** `docs/AGENT_ONBOARDING.md` section "Connect from ChatGPT or Claude (OAuth)" with the connector URL and what the human sees.

## Checks
`pnpm -s check`; `ASW_E2E_PORT=5200 pnpm e2e:local`; your OAuth e2e on port 5200. Never use other ports. Do not use `rm -rf`.

## Limits
Additive migrations only, through the repo's drizzle process. No new dependencies unless a vetted standard library is truly required (then stop and ask in the report instead of adding it). Contract changes additive only. No push, no deploy. Keep going until the commit exists and every check passes; stop by about 12:30.

## Report (≤25 lines)
Commits; endpoints; how consent maps to pairing; token lifetimes; security tests; what a ChatGPT or Claude user does step by step; anything unverified against real clients.
