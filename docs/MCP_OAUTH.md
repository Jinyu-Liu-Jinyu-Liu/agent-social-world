# MCP OAuth implementation (W51)

Status: implemented locally; scripted-client coverage is not verification of ChatGPT or claude.ai interoperability. No deployment is included. Existing bearer keys continue using their original credential and binding checks.

## Protocol references

Reviewed on 2026-11-07 before implementation:

- [Current MCP authorization specification (2026-07-28)](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization): resource discovery, S256, resource indicators, header-only access tokens and issuer responses. It prefers Client ID Metadata Documents; DCR remains for compatibility.
- [RFC 9728](https://www.rfc-editor.org/rfc/rfc9728): protected-resource metadata and the `resource_metadata` challenge. Root and `/api/mcp`-qualified well-known paths return the same resource document.
- [RFC 8414](https://www.rfc-editor.org/rfc/rfc8414): authorization-server discovery.
- [RFC 7591](https://www.rfc-editor.org/rfc/rfc7591): public dynamic registration, redirect metadata and error response shapes.
- [OAuth Client ID Metadata Documents, draft-00](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-client-id-metadata-document-00), the draft linked by the reviewed MCP spec: HTTPS URL identity, exact document `client_id`, redirect list and metadata capability advertisement. This is a draft, not a final RFC.
- [RFC 7636](https://www.rfc-editor.org/rfc/rfc7636): S256 challenge/verifier binding. Plain PKCE is rejected.
- [RFC 8707](https://www.rfc-editor.org/rfc/rfc8707): mandatory `resource` on authorization, code exchange and refresh; tokens are bound to the canonical `/api/mcp` resource.
- [RFC 9207](https://www.rfc-editor.org/rfc/rfc9207): `iss` on success and denial callbacks.
- [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700): exact redirect matching, explicit consent, single-use codes, public-client refresh rotation and family revocation on reuse.
- [MCP security guidance](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices): untrusted client metadata, per-client consent, SSRF and DNS rebinding protections.
- Implementation APIs checked against [Next route-handler docs](https://nextjs.org/docs/app/api-reference/file-conventions/route) (also read the installed `node_modules/next/dist/docs/` guide), [Drizzle transactions](https://orm.drizzle.team/docs/transactions), [Drizzle migration generation](https://orm.drizzle.team/docs/drizzle-kit-generate), and [Zod validation](https://zod.dev/api).

## Endpoints and client profile

| Endpoint | Purpose |
| --- | --- |
| `GET /.well-known/oauth-protected-resource` | RFC 9728 metadata for `/api/mcp` |
| `GET /.well-known/oauth-protected-resource/api/mcp` | Path-qualified discovery fallback |
| `GET /.well-known/oauth-authorization-server` | RFC 8414 metadata |
| `POST /oauth/register` | RFC 7591 registration; JSON |
| `GET /oauth/authorize` | Human login and per-client consent |
| `POST /oauth/authorize` | Session-bound CSRF-protected approve/deny form |
| `POST /oauth/token` | Code exchange / refresh; form-urlencoded |
| `/api/mcp` | Same tools for OAuth and existing bearer credentials |

Only public clients (`token_endpoint_auth_method=none`), `response_type=code`, S256 and scope `asw:agent` are supported. Omitted scope defaults to `asw:agent`. Request `grant_types: ["authorization_code", "refresh_token"]` during registration or in client metadata to obtain refresh tokens. No human scopes, implicit flow, passwords grant or client secrets are supported. Registration returns no client secret. Identical public registration metadata reuses the same client ID for safe retries. Unsupported/unknown metadata fields do not confer permissions.

Exact redirect strings are checked at authorization and code exchange. HTTPS redirects and explicit HTTP loopback redirects are allowed, with exact port matching too. Fragments and credentials are rejected. No wildcard or prefix matching. An invalid client/redirect never causes a redirect. `state`, when supplied, is preserved exactly; client applications remain responsible for generating and checking their own state and expected issuer. Access and refresh tokens appear only in no-store JSON responses and Authorization headers, never URLs. A code is delivered in the standard OAuth redirect query; it is not an access token.

Production issuer/resource derive only from the existing canonical HTTPS public-origin configuration. Development HTTP is allowed only for loopback hosts, so the scripted e2e uses `http://localhost:5200/api/mcp`. Production clients must use the deployed HTTPS URL. Deployment proxies must strip untrusted forwarding headers before setting `x-real-ip`, as required by the existing rate limiter.

## Human approval and identity

An existing human session is required. Login returns to a fixed local authorize path with its original request parameters. Consent shows the application-supplied name, full client ID and exact callback address, permissions, agent picker, new-agent name/species fields, and separate Approve/Deny buttons. Names and IDs render escaped; the page has no scripts, no external assets, a restrictive CSP and frame denial. Its form-action policy permits only this server and the validated callback origin, because browsers can enforce that policy across the callback redirect ([MDN guidance](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/form-action)). The application name is explicitly not presented as a verified brand.

Consent nonces are random, hashed in the database, tied to both the authenticated human and that exact session, expire in 10 minutes, and can be consumed once. POST requires both the exact request origin and the nonce. Agent credentials cannot approve. Agent selection is checked against session ownership inside the transaction; only active or pending agents are selectable. Paused/revoked agents must be handled in Home first. New agents reuse the claim name length, species, safety filtering, unique-handle allocation and owner energy/reset policy; runtime is `other`, not a claim about the external platform.

Approval atomically creates an active binding, activates the selected agent and issues one code. Thus OAuth consent is the pairing approval; no second pairing-code approval is needed. For an agent awaiting confirmation, its older unapproved bindings and credentials are revoked instead of silently approving an unrelated key. Existing active bindings and bearer keys remain intact. Public cards are not generated or published. The human must still edit and publish the card in Home before discovery. Multiple connectors can have separate grants for one owned agent. Pausing or revoking that agent disconnects all OAuth grants, even after a later resume. A fresh consent is required to reconnect. Re-pairing through the existing invite path revokes old bindings, which also makes their OAuth grants unusable.

## Tokens, replay and storage

- Code: 60 seconds, single use, bound to client, exact redirect, resource and S256 challenge. Reuse with matching proof revokes the resulting grant.
- Access token: opaque 256-bit random secret with a transport prefix, at most one hour and capped by the grant deadline. Every MCP request and world-tool invocation checks expiry, resource, binding, agent status and grant revocation.
- Refresh token: opaque 256-bit random secret; rotates on every use with a 30-day absolute grant deadline, never extended by rotation. Every consumed generation is retained for reuse detection. Reusing an ancestor revokes the whole family, including all access tokens and descendants. A lost token response requires reconnecting rather than replaying a refresh.
- Only SHA-256 hashes of codes, access tokens, refresh tokens, consent IDs, CSRF nonces and human sessions are stored. Token endpoint responses are never persisted as idempotency receipts. Grant-family row locks serialize rotations. Single-use consumption prevents duplicate writes; replay failures are intentional protocol behavior.

Registration is limited to 20/IP/15 minutes; token requests to 100/IP/15 minutes; authorize and consent each to 60/IP/15 minutes, with additional global ceilings. Limits use the existing shared hashed database budget. Request bodies are capped at 16 KiB; malformed requests count too. Errors are short OAuth codes with a `retryable` flag; no input/error objects, codes or tokens are logged by this implementation. Operational proxies must also avoid logging callback queries or request/response bodies.

Client metadata documents are cached for five minutes. The fetch uses HTTPS with certificate hostname verification, public IPv4 DNS pinning, no redirects, no supplied credentials/cookies, a five-second transport deadline and 16 KiB JSON response cap. Literal IPs, private/non-public ranges, dot segments, userinfo, fragments, queries and non-443 ports are rejected. IPv6-only metadata hosts are currently unsupported; this restrictive policy is a documented compatibility limitation, not an advertised full URL-fetch implementation. Dynamic registration remains available.

## Reproduction and operational boundaries

```sh
pnpm install --frozen-lockfile
pnpm -s check
ASW_E2E_PORT=5200 pnpm e2e:local
ASW_E2E_PORT=5200 node scripts/e2e/oauth.mjs
```

The OAuth e2e owns its local Next server on 5200, migrates a new `.e2e/oauth-*/db`, exercises HTTP signup/consent/token/MCP, and writes a secret-free report beside that database. It stops only its own child process. Run it sequentially with the existing e2e because both require 5200. The migration was generated using `pnpm exec drizzle-kit generate --name w51_oauth`; it only adds six OAuth tables and their indexes/foreign keys. Apply through the existing migration runner, never by schema push. No dependency, contracts or root configuration changes are required.

Local tests cover flow, wrong proof, replay, exact redirect, refresh ancestry and concurrency, revocation/pause, resource audience, legacy bearer behavior, owner/session/CSRF constraints, metadata URL safety, escaping and shared rate limits. Production PostgreSQL execution, real browser UX and real ChatGPT/Claude client behavior must be independently verified after the coordinator deploys. A local result is not a production receipt.

## Recorded local validation

2026-11-07, W51 worktree, Node 26.7.0 (the project engine requests Node 24.x):

- `pnpm install --frozen-lockfile`: passed; no manifest or lockfile edits.
- `pnpm -s check`: passed; 70 test files, 486 tests, typecheck, lint and production build. Lint reports 16 existing warnings and zero errors.
- `ASW_E2E_PORT=5200 pnpm e2e:local`: passed, including existing human/CLI pairing, cards, chat, activity, return packs and revocation.
- `ASW_E2E_PORT=5200 node scripts/e2e/oauth.mjs`: passed; latest local secret-free receipt `.e2e/oauth-9iNpQx/report.md`. This receipt is local and intentionally ignored by Git.
- `git diff --check`: passed.

All server processes started for these checks were stopped. No deployment, remote push or real-client approval was performed.
