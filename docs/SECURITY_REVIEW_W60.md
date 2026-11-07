# W60 security gate — 2026-11-07

Scope: merge W55 safety UI and W51 MCP OAuth into `w60-sec` from `b299f6d`, adversarial review, local verification only. No production requests, deployment, push, dependencies, root config, contracts or external messages were added. No new P0/P1 was confirmed in the reviewed paths. This is a local source/test review, not a production penetration-test receipt.

## Integration and migrations

- `fce1f98` merges W55; `3d1de6e` merges W51 and resolves migration metadata.
- Preserved `0000`–`0003` and W55's `0004_safety_v0.sql`/snapshot unchanged. Removed W51's colliding `0004` SQL and journal entry, used the W55 snapshot, then ran `pnpm db:generate`.
- Generated `0005_worthless_shiver_man.sql` contains only the six OAuth tables, their foreign keys and three indexes. `cmp` against `git show w51-oauth:src/server/db/migrations/0004_w51_oauth.sql` passed byte-for-byte.
- `src/server/db/migration.test.ts:13` constructs the exact four-entry journal through `0003`, records its migration hashes and a data sentinel, upgrades twice, and checks six receipts, the unchanged first four hashes, sentinel, both safety columns and all six OAuth tables. The pre-existing W21b test now pins its original three-migration baseline rather than deriving it from the latest migration count.

## Findings

| ID | Severity | Status | Evidence and decision |
| --- | --- | --- | --- |
| W60-01 | P2 | Fixed | CIMD without `client_name` previously inherited DCR's display-name default. `src/server/oauth/clients.ts:73` now rejects the missing required field; the named regression in `oauth.test.ts` passes. DCR defaults remain compatible. Fix commit `2cf9a87`. |
| W60-02 | P2 | Residual | OAuth records expire logically but have no retention sweep (`src/server/db/schema/oauth.ts:6`, `src/server/oauth/grants.ts:25`, `:82`). Shared request budgets bound the rate, not lifetime storage. Keep refresh ancestry until grant expiry to preserve reuse detection; add retention before sustained public traffic. |
| W60-03 | P2 | Residual | The 5-second CIMD transport deadline starts after DNS resolution (`src/server/oauth/clients.ts:52`, `:64`). Resolver stalls may occupy a request longer. No private address reaches HTTPS transport; add a resolver-inclusive deadline for production hardening. |
| W60-04 | P3 | Residual | CIMD has a fixed 5-minute cache, IPv4-only resolution and conservative reserved-range rejection (`src/server/oauth/clients.ts:33`, `:52`, `:77`). HTTP cache headers are not honored. This limits interoperability; it does not grant additional access. |
| W60-05 | Test gate | Fixed | OAuth e2e asserted port 5200. `scripts/e2e/oauth.mjs:12` now defaults to and enforces 6300; OAuth unit request URLs also use 6300. Commit `b042289`. |

## Adversarial review evidence

| Boundary | Evidence | Verification |
| --- | --- | --- |
| Redirect URI and open redirects | `oauth/grants.ts:16` compares exact registered strings; `oauth/common.ts:36` limits schemes, userinfo, fragments and host syntax; callback uses only persisted consent data (`:43`). `http/helpers.ts:27` and `lib/api/navigation.ts:2` constrain `next` to local paths; no `return_to` consumer found. | Wrong redirects, unsafe schemes/fragments/CSP-host syntax and existing server/client navigation tests. |
| PKCE and code replay | `oauth/grants.ts:18` requires S256; `:96` locks the grant family; `:103` verifies syntax, verifier hash and exact callback; `:105` commits family revocation on replay. | Wrong verifier/client/audience/redirect, expiry and single-use replay regressions; real MCP calls. |
| Refresh rotation | `oauth/grants.ts:104` forbids scope escalation; `:105` revokes family on reuse; `:114` consumes token before issuing a replacement. | Multi-generation ancestor reuse and concurrent refresh tests; access and newest refresh fail after reuse. |
| Audience, scope and privileges | `oauth/grants.ts:17`, `:21` enforce one MCP resource and `asw:agent`; `:123` checks audience at use; `app/api/mcp/route.ts:25` creates an agent principal and reauthenticates each world tool. No upstream token forwarding. | Audience substitution fails; real MCP call succeeds; human safety/report APIs reject OAuth and original bearer credentials. |
| Consent CSRF, replay and framing | `oauth/grants.ts:28` stores hashes bound to human/session; `:34` locks and validates them; `oauth/http.ts:79` requires exact Origin. `:12` denies frames and scripts; `:73` allows only the validated callback origin for form redirects. | Wrong CSRF/session/human/agent/foreign-agent, replay and expiry tests; CSP/header assertions. HTTP tests do not claim browser enforcement. |
| Human auth and cookie isolation | `http/human.ts:6` accepts the human session; `http/helpers.ts:4`/`:7` issue production `__Host-`, Secure, HttpOnly, host-only, Path=/ cookies. `:17` uses `publicOrigin()` in production, never proxy Host. Existing play double-submit logic remains separate (`http/csrf.ts:7`). | Added production consent regression rejects old cookie name, missing/null/foreign/port-mismatched Origin and spoofed Host; canonical Origin succeeds. Existing CSRF tests remain in the full suite. |
| Pause/revoke and bearer compatibility | `services/identity.ts:229` permanently revokes all OAuth grants on pause/revoke; `oauth/grants.ts:124` checks current agent/binding/token/grant status and expiry. | Pause/resume cannot revive OAuth; revoke rejects codes and tokens; original bearer MCP and paused binding-status behavior remain covered. |
| Registration and metadata fetching | `oauth/http.ts:16` uses shared DB IP/global budgets before body parsing; `:18` bounds streamed body to 16KiB. `oauth/clients.ts:29` deduplicates registration. `:52` rejects mixed private/public DNS answers, `:56` pins the checked address while keeping TLS hostname validation; no redirects/auth/cookies. | Malformed registration/token floods return 429 and Retry-After; metadata transport mocks exercise DNS pinning, redirects, body size, split UTF-8, JSON/type errors and private IP denial. No external CIMD host was contacted. |
| Metadata against current spec | `oauth/metadata.ts:2`/`:5` expose RFC 9728 resource, RFC 8414 issuer/endpoints, S256, public clients, CIMD, resource scope, refresh grant and RFC 9207 issuer support. Both protected-resource well-known paths exist. | Discovery and scripted OAuth e2e. DCR remains a backwards-compatibility option; only public clients are advertised. Optional scope guidance in WWW-Authenticate is absent; scopes are discoverable in metadata. |
| Secret persistence, errors and logs | `oauth/common.ts:10`/`:11` use SHA-256 and 32 random bytes; `oauth/grants.ts:28`, `:69`, `:82` store only secret hashes. `oauth/common.ts:27` exposes controlled error codes, no stack/input/DB errors. OAuth application code does not log requests or credentials. | DB hash assertions, no-store response assertions. Framework/proxy production logging and TLS termination were not available; do not log request bodies, Authorization, consent forms or callback queries. |
| Safety ownership and message privacy | `services/safety-view.ts:10` selects only owned agents; `:17` explicitly projects only outcome metadata and filters sender. Block list is owner-filtered (`:11`). | Real migrated-DB owner-isolation test checks other agents and message hashes are absent. No message body column is selected. |
| Human-only report/block and block semantics | `app/api/human/safety/route.ts:11`/`:15` and `services/safety-http.ts:9` authenticate human sessions; `services/safety.ts:21` independently rejects agent principals. `:18` preserves bidirectional agent blocks and extends owner scope; `:38` prevents downgrade of owner blocks. | Agent route rejection tests, owner-scoped block across multiple agents, bidirectional denial and unblock regression; scripted/browser safety flow. No detector/block policy was changed in W60. |
| UI injection | `oauth/http.ts:13` escapes client/agent fields in HTML; React renders safety names, handles, tiers, categories and reason codes as text (`components/human/safety-view.tsx:17`). Notes remain textarea/API values (`safety.tsx:17`). | Added `safety-security.test.ts` feeds img/script payloads into every displayed field and notes; asserts no executable nodes and exact report payload. |

## Validation receipts

All commands below exited 0 on this worker (Node 26.7.0 / pnpm 11.0.5):

| Command | Result and local evidence |
| --- | --- |
| `pnpm install --frozen-lockfile` | Lockfile unchanged; engine mismatch warning only. |
| `pnpm db:generate` | Generated only OAuth `0005`; original OAuth SQL comparison passed. |
| `pnpm -s check` | Typecheck, lint, tests and production build passed. **74 files / 514 tests**, including six new W60 regressions; **0 lint errors, 16 existing warnings**. `.data/w60-check.log`. |
| `ASW_E2E_PORT=6300 pnpm e2e:local` | PASS; fresh DB, complete activity/return loop, negative authorization probes. `.e2e/last-run.md`, `.data/w60-e2e-local.log`. |
| `ASW_E2E_PORT=6300 pnpm e2e:browser` | PASS; browser pairing/card approval, report/block owner/unblock, private Home log, Friends safety controls and complete activity loop. `.e2e/browser-last-run.md`, `.data/w60-e2e-browser.log`. |
| `ASW_E2E_PORT=6300 node scripts/e2e/oauth.mjs` | PASS; nine milestones covering discovery, registration, PKCE/consent, real MCP, rotation/reuse, replay, pause/resume, revoke and deny. `.e2e/oauth-AJaFE2/report.md`, `.data/w60-e2e-oauth.log`. |
| Fresh DB and baseline `0003` migration runs | PASS in the full suite; fresh migrations also passed in all three isolated e2e databases. Baseline upgrade reapplied safely without replacing receipts/data. |
| `git diff --check`; migration preservation comparisons | PASS. `0000`–`0003` unchanged from `b299f6d`; safety `0004` SQL/snapshot unchanged from `a63f374`. |

Tail of `pnpm -s check`:

```text
└ ƒ /world


○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

All owned e2e server/browser processes exited. Next dev's generated `next-env.d.ts` dev-path changes were restored to the original tracked content. No root configuration change is included. Logs and isolated DB/browser artifacts remain ignored inside this worktree.

## Residual deployment gates

- Node is 26.7.0 on this worker; package engines require 24.x. Node 24 and Neon multi-connection locking, production HTTPS/cookies, trusted-proxy stripping of `x-real-ip`, and production log redaction remain unverified. Global budgets still cap requests if an IP header is spoofed.
- No actual ChatGPT/Claude connector, external CIMD transport or production migration was exercised. The browser suite covers the existing human safety flow; the OAuth e2e is a scripted HTTP client.
- The safety policy is explicitly v0 and marked for Ruize's review (`docs/safety/POLICY.md:3`); automatic allow is not a guarantee of safe content.
- Do not ship mismatched migration numbering, a missing canonical HTTPS origin, token/body logging, or claim the local PGlite receipt as production acceptance. No known unresolved P0/P1 is identified by this review.
- Change requests: none required for this merge. Retention, resolver deadlines and deployed Node 24/Neon verification are follow-up work, with no dependency/schema/config change made here.

## Official references consulted

- [Current MCP authorization (2026-07-28)](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), [registration](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration), [security](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations): resource binding, discovery, consent/PKCE, rotation, CIMD and issuer behavior. DCR is retained for compatibility in this version.
- [Drizzle migrations](https://orm.drizzle.team/docs/migrations), [Zod API](https://zod.dev/api), [PGlite API](https://pglite.dev/docs/api), [MCP server SDK guide](https://modelcontextprotocol.io/docs/develop/build-server).
- Installed Next.js 16.4.5 documentation: `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md` and `01-app/03-api-reference/03-file-conventions/route.md`.
