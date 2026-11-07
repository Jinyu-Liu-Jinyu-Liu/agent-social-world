# W60 security gate — 2026-11-07

Scope: merge W55 safety UI and W51 MCP OAuth into `w60-sec` from `b299f6d`, adversarial review, local verification only. No production requests, deployment, push, dependencies, root config, contracts or external messages were added. No new P0/P1 was confirmed in the reviewed paths. This is a local source/test review, not a production penetration-test receipt.

Earlier sections retain historical receipts. The final production-dreams alignment section is authoritative for the current migration order, upgrade baseline and integrated check results.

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

## W59 provider-login follow-up — 2026-11-07

Merged `w59-login` at `f1dbccb` (including `580e727`) in merge commit `a0872fc`. The branch contained **two** migrations: `0004_oauth_identities` and `0005_human_verified_email`. Both incoming SQL files and their conflicting metadata were replaced by generated `0006_exotic_magus.sql`. A normalized statement-set comparison against both original files passed: three provider tables, one identity foreign key/unique constraint, and `humans.email_verified DEFAULT false NOT NULL`, with no unrelated changes. Existing `0000`–`0005` SQL/snapshots are unchanged from `6e9b4a6`. The Settings merge retains both `BlockedList` and explicit sign-in method controls.

### Additional findings and fixes

| ID | Severity | Status | Evidence and rationale |
| --- | --- | --- | --- |
| W60-06 | P2 | Fixed (`da2a475`) | `auth/providers/index.ts:72` now checks an explicitly supplied `azp` even when `aud` is a single matching string. Previously a conflicting authorized party was accepted in that case. The signed-token regression demonstrates rejection after the repair. Rated defense-in-depth: the callback already requires single-use state, a matching nonce and a server-side PKCE code exchange; no practical account-takeover path was established. |
| W60-07 | P2 | Fixed (`da2a475`) | `auth/providers/index.ts:73` now rejects non-finite numeric `exp`/`iat` and malformed or future `nbf`, rather than ignoring a nonnumeric `nbf`. Signed temporal-claim regressions cover the type/future/expired boundaries. No caller-controlled token-substitution route was established. |
| W60-08 | P2 | Residual | Discovery/JWKS use a fixed one-hour cache (`auth/providers/index.ts:19`, `:26`). Unknown `kid` triggers a refresh (`:62`), which is tested; same-`kid` key replacement can deny login until cache expiry, and upstream HTTP cache directives are not honored. Cache-expiry/revocation policy needs production hardening. This does not accept an invalid signature. |
| W60-09 | P2 | Residual | Provider start shares the persistent 100/IP sign-in budget, and callback shares 10/email (`auth/flow.ts:44`, `:93`); there is no provider-wide global budget. Proxies must strip caller-supplied `x-real-ip`; distributed-start floods need an edge/global cap. State/pending rows expire after ten minutes and are pruned by the next respective flow. |
| W60-10 | P2 | Deployment review required | App handlers do not log secrets, but Next/proxy access logging can include callback query strings. The local OIDC harness retains child output only in memory and does not persist callback request logs. Do not log callback `code`/`state`, cookies or provider tokens. Root logging configuration is unchanged under the work-order config boundary; see `docs/AUTH_SETUP.md:39`. |

No new P0/P1 was confirmed in this scoped follow-up. A general absence-of-vulnerabilities guarantee is not claimed.

### Additional attacker-boundary evidence

| Boundary | Current source evidence and test result |
| --- | --- |
| ID token trust | `auth/providers/index.ts:33` validates discovery issuer and HTTPS endpoint host allowlists; redirects from upstream fetches are disabled. `:59` pins RS256, validates `kid`/RSA/signing purpose/algorithm, `:65` ties Microsoft tenant issuer and key issuer, `:71` checks audience/authorized party, `:73` enforces expiry/issued-at/nonce/subject, and `:74` verifies the signature with the trusted JWKS. `auth/providers/security.test.ts` exercises signed bad issuer/audience/azp/time/nonce, wrong signature/algorithm/key purpose, cached keys, new-kid rotation, and Microsoft wrong tenant/key issuer. |
| GitHub identity | `auth/providers/index.ts:89` retrieves the authenticated user and email list from fixed GitHub endpoints, uses immutable numeric user ID and primary verified email (`:91`), and returns no access token (`:100`). The GitHub regression rejects an unverified primary even when a verified secondary exists. No upstream tokens are persisted. |
| State/PKCE cookies | `auth/flow.ts:14` issues HttpOnly/Lax/Path=/ cookies, with Secure and `__Host-` in production; `:24` HMAC-seals provider/state/verifier/nonce/next/expiry (and linking session hash), `:31` validates integrity and expiry. Only a hash of random state is stored (`:49`), and `:88` atomically consumes it before exchange. Production cookie, forged state, DB expiry and replay tests pass. Cookies necessarily carry the browser's verifier; raw verifier is not stored in the database. |
| Explicit account linking and pre-registration | `auth/flow.ts:101` signs in only a previously linked provider/subject; matching account email without a link is refused (`:107`). Onboarding also refuses a password-account race (`:132`). `:39` requires a human session and exact Origin to start linking, `:70` rechecks/locks that same unexpired session, and identity uniqueness prevents transfer (`:72`). Existing tests cover preregistered password account refusal, wrong-session refusal and linked-elsewhere refusal. No email-only account linking or password session is issued on a collision. |
| Removing a sign-in method | `auth/flow.ts:162` serializes on the human row and locks the session, scopes identity removal to the authenticated human, and counts password/provider methods before deletion (`:168`). Sequential, idempotent and concurrent last-method removal tests pass. A stored provider identity whose provider is later disabled still counts as a method; availability/recovery after configuration changes remains an operational limitation. |
| Onboarding and CSRF | `auth/flow.ts:122` requires exact Origin; identity/email come only from an unexpired hashed pending handle consumed in the transaction (`:130`), not form input. `:126` validates name/location/range/timezone; `:127` applies the relay rule. Regression rejects missing/null/foreign Origin, empty names, invalid timezone/coordinates/JSON, expired handles and replay. React renders provider names as inert form values (`components/human/oauth-onboarding.tsx:10`). |
| Redirects and session fixation | `auth/flow.ts:33` derives provider callback URI from canonical `publicOrigin()`, and `:46`/`:105`/`:139` constrain `next` with `safeNext`. Every sign-in creates a random session (`:54`, `:128`) and stores only its hash, ignoring an attacker-chosen incoming session cookie. Existing session binding and cookie rules remain intact. Added production regression verifies a new host-prefixed session and its persisted hash. |
| Google login → MCP approval | `auth/flow.test.ts:153` obtains a production-style provider session, opens `/oauth/authorize`, approves with its human session/Origin/CSRF, exchanges the S256 code and authenticates the resulting agent with the same owner. `scripts/e2e/oidc.mjs:47` additionally exercises actual Next routes: provider sign-in retains the full MCP request, rotates the session, shows consent, issues an MCP token and successfully calls real `asw_look`. Upstream Google responses are explicitly fake in this isolated dev harness; no real connector or production credential was used. |
| Rate limits and errors | `auth/flow.test.ts:211` primes the shared persistent IP/account budgets and verifies 429/Retry-After, retryable errors and no human session. Unknown provider/errors return controlled codes; verified-email account collisions reveal only the claimed email's existing-method category, without email/token/stack output. No new body-supplied identity or agent-to-human privilege path was found. |

### Follow-up validation

All commands below exited 0 on the integrated W59 revision (Node 26.7.0 / pnpm 11.0.5), with local listeners restricted to 6300:

| Command | Final result / evidence |
| --- | --- |
| `pnpm -s check` | **76 test files / 545 tests passed**, typecheck and production build passed; **0 lint errors, 16 warnings**. `.data/w60-login-check.log`. |
| Fresh and baseline `0003` DB migrations | PASS in the full suite: seven migration receipts, old hashes/data preserved, upgrade replay safe; all three provider tables, six MCP tables and safety/verified-email columns present. Fresh databases also migrated in each e2e. |
| `ASW_E2E_PORT=6300 pnpm e2e:local` | PASS full activity/return/revocation loop. `.data/w60-login-local.log`, `.e2e/last-run.md`. |
| `ASW_E2E_PORT=6300 pnpm e2e:browser` | PASS full browser loop, pairing/card approval, merged Settings unblock and owner/report/Friends safety controls. `.data/w60-login-browser.log`, `.e2e/browser-last-run.md`. |
| `ASW_E2E_PORT=6300 node scripts/e2e/oauth.mjs` | PASS all MCP OAuth milestones. `.data/w60-login-mcp-oauth.log`, `.e2e/oauth-TqnnCB/report.md`. |
| `ASW_E2E_PORT=6300 node scripts/e2e/oidc.mjs` | PASS provider security cases and Google → MCP consent → real `asw_look`, with a fresh session. `.data/w60-login-oidc.log`. Initial harness origin mismatch (`127.0.0.1` vs Next's `localhost`) was corrected by consistently using localhost, without weakening audience or redirect validation. |
| SQL and scope checks | PASS normalized SQL comparison, unchanged previous SQL/snapshots, `git diff --check`; dependencies, contracts and root config unchanged. |

Tail of the successful integrated `pnpm -s check`:

```text
└ ƒ /world


○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

All owned servers/browser children exited. The generated `next-env.d.ts` dev-type-path changes were restored; only intended code/tests/docs/migration changes are committed. Fix: `da2a475`; integration tests/harness: `877b6dc`.

Change request for JL before production acceptance: configure or verify suppression/redaction of provider callback query strings in Next development and production proxy/platform access logs. The installed Next.js `01-app/03-api-reference/05-config/01-next-config-js/logging.md:61` confirms `logging.incomingRequests.ignore` controls development request logging; production proxy logging needs its own verification. No root logging configuration was changed.

Production Google client environment variables were reported configured by JL in the work order; this worker did not inspect or use them. Live Google/GitHub/Microsoft issuer behavior, provider console redirect configuration, Microsoft verified-email availability, deployed TLS/cookies/access-log redaction, Node 24 and Neon concurrency remain unverified. No deployment, push, production request or dependency/config/contract modification was performed.

Additional official sources consulted: [OIDC Core ID token validation](https://openid.net/specs/openid-connect-core-1_0.html#IDTokenValidation), [Google OIDC](https://developers.google.com/identity/openid-connect/openid-connect), [GitHub OAuth code flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps), [Microsoft ID token claims](https://learn.microsoft.com/en-us/entra/identity-platform/id-token-claims-reference) and [signing-key rotation](https://learn.microsoft.com/en-us/entra/identity-platform/signing-key-rollover). Installed Next.js route-handler guidance was reread before integrating the routes.

## Final alignment with production dreams 0004 — 2026-11-07

Merged local `main` at `ccfcb23` in `fa6f034`, including W49 agent kit, W68 guide, W45 group tables and W53 dreams. Production's dreams-0004 status is coordinator-supplied; no production database was accessed. Main's SQL and snapshot for `0004_wakeful_lila_cheney`, and all five original journal entries, compare exactly with main.

Authoritative migration order:

1. `0000_skinny_edwin_jarvis`
2. `0001_omniscient_korath`
3. `0002_square_blonde_phantom`
4. `0003_curvy_logan`
5. `0004_wakeful_lila_cheney` — production dreams, unchanged
6. `0005_overjoyed_wallop` — safety
7. `0006_goofy_tana_nile` — MCP OAuth
8. `0007_overconfident_masked_marvel` — provider login

The branch-only safety/MCP/provider SQL, snapshots and journal entries were removed. Three sequential `pnpm db:generate` runs against the dreams baseline generated the final snapshots and migrations. Each generated SQL statement set matches its respective pre-merge migration at `4f43b6f` exactly after ignoring statement-breakpoint formatting/order. None of `0005`–`0007` contains `scene_delivered_at` or another dreams alteration. Generation logs: `.data/w60-generate-safety.log`, `.data/w60-generate-mcp.log`, `.data/w60-generate-provider.log`.

Conflict resolution preserves the new `DreamsSection`, SafetyLog and Friends safety controls on Home. It also combines W45's waiting-table cancellation on block with owner-scoped/sticky blocks. An owner block now closes tables shared with any agent of the blocked owner, including when the selected target is not seated; the added group-table regression covers that integration boundary.

Migration proofs in `src/server/db/migration.test.ts`:

- Fresh database: runs all migrations and asserts all eight SHA-256 receipts in journal order, plus a working `system_meta` write/read.
- Production-equivalent baseline: builds a local database from exactly main's first five migrations through dreams `0004`, inserts a historical dream with a non-null delivery timestamp and a metadata sentinel, then upgrades through `0007` twice. It asserts eight receipts, unchanged original five hashes, preserved dream data/delivery time and sentinel, all nine MCP/provider tables and the three safety/provider columns. Duplicate dream-column migration would fail this path.
- Existing older-baseline upgrade tests remain intact. No existing local or production user database was rewritten.

Final verification: every command exited 0 on the merged `fa6f034` source. Node remains 26.7.0 / pnpm 11.0.5; the previously documented production/live-provider limits still apply.

| Gate | Result / evidence |
| --- | --- |
| `pnpm -s check` | **83 files / 563 tests PASS**, production build PASS; 0 lint errors, 16 warnings. `.data/w60-main-check.log`. |
| Fresh `0000 → 0007` | PASS; eight exact ordered migration hashes/receipts. Full suite and focused migration run (`.data/w60-main-focused.log`, 4 files / 23 tests PASS). |
| Production-equivalent dreams `0004 → 0007` | PASS; original five hashes, historical dream/delivery timestamp and sentinel preserved; second upgrade is a no-op. Same migration-test receipts. |
| `ASW_E2E_PORT=6300 pnpm e2e:local` | PASS full activity, Home return, reunion and revocation flow. `.data/w60-main-local.log`. |
| `ASW_E2E_PORT=6300 pnpm e2e:browser` | PASS pairing, merged Home/Settings safety UI, activity and return/revocation flow. `.data/w60-main-browser.log`. |
| `ASW_E2E_PORT=6300 node scripts/e2e/oauth.mjs` | PASS all MCP OAuth gates. `.data/w60-main-mcp-oauth.log`, `.e2e/oauth-9iiufw/report.md`. |
| `ASW_E2E_PORT=6300 node scripts/e2e/oidc.mjs` | PASS explicitly fake Google IdP → actual Next human sign-in → preserved MCP request → consent → real local `asw_look`, plus linking/onboarding/denial/replay cases. `.data/w60-main-google-mcp.log`. |

Successful check tail:

```text
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

All owned e2e children exited. Next dev's generated `next-env.d.ts` type-path change was restored. No production migration, deployment, push, external message or dependency/root-config edit was performed. The merge includes main's authorized contract and feature changes; local conflict-resolution additions are limited to preserving both Home features and block/table semantics.
