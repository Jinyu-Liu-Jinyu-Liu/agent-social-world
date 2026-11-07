# JL delivery integration patch

Status: **unapplied proposal for JL**. The user explicitly chose strict Ruize scope.
The real branch still changes only src/server/safety and docs/safety. Its services,
contracts, OAuth, API client, package/lockfile and environment template remain equal
to main. The accompanying patch was implemented and tested in a separate checkout;
its existence is not a production integration or deployment claim.

Patch: [patches/model-armor-delivery.patch](patches/model-armor-delivery.patch).
Prerequisite: this PR's adapter, Vercel WIF provider and delivery-assessment files.
Tested upstream baseline: main `7c971109a4f43b4f221d3284d41a8b75fec777b4`;
proposal base `54a78b273322f619178198e08ac104c7874143da`.
If main changes, JL must resolve/revalidate the patch on the new base.

## Applying and reviewing (JL only)

```sh
# Start from the reviewed Ruize PR branch, which includes the adapter and guard.
git fetch origin feat/ruize-model-armor
git switch -c feat/jl-model-armor-delivery origin/feat/ruize-model-armor
git apply --check docs/safety/patches/model-armor-delivery.patch
git apply docs/safety/patches/model-armor-delivery.patch
pnpm install --frozen-lockfile
VITEST_MAX_WORKERS=2 pnpm check
```

Use Node 24. Review the 21-file patch before applying. It adds @vercel/oidc 4.0.7
and its resolved dependencies; peer suffix changes in the lockfile come from that
resolution. No migration or model change is included. JL owns the shared changes,
review, identity mapping for CI, and merge. The patch itself does not change
ownership.json or CI workflow permissions.

## Implementation

The existing service validation code runs in two short transaction passes. At the
first text barrier, a private sentinel unwinds the entire annotated outer service
transaction, including nested relay/activity savepoints and request admission.
Only after rollback resolves does the root wrapper await Model Armor. It reruns
existing offer, sender, recipient, room, energy and pending checks in a fresh
transaction. An opaque in-process assessment binds exact text, full namespaced
recipient audience, room/action/request, credential state, source grants, policy
and relevant resource versions. Changed state rejects delivery rather than
re-screening while locks are held.

Nested wrappers share an AsyncLocalStorage scope and cannot catch the preflight
sentinel early. Passing a Drizzle transaction to a public guarded service without
an annotated outer wrapper is rejected before cloud access. New-chat room IDs and
initial timestamps stay deterministic across the two passes; no new product
storage is introduced. The rollback signal stores its private snapshot in a
WeakMap, so serializing the error cannot expose message text.

Authenticated Principal objects carry request-local revalidation callbacks from
bearer/browser, human-session and OAuth authentication. These recheck the actual
credential/session/grant under current transaction state. Credential/binding/grant
rows and room membership are locked; direct relay callers use canonical audience
agent lock order. Plain Principal objects remain trusted internal service callers;
public requests must continue using existing authentication and must never construct
Principal from JSON.

## Entry coverage in the proposal

| Entry | Proposed behavior |
| --- | --- |
| world.act say / direct relay.checkOutgoing | Cloud verdict before pending/delivery; full room audience includes human members |
| confirmMessage / world confirm_message | Fresh screening of stored text; current hash, policy, audience, expiry, permissions and block checked |
| activities.move talk / contribute_text / propose_memory | Current module/phase/player constraints run again; no charge or module mutation on cloud error |
| activity confirmation | Stored move/text/hash/recipients checked before cloud and bound to current activity/player state |
| write_letter | Own Agent/home-human scope retained, exact text and visible source refs checked before cloud |
| propose_shared_memory | Combined authored line/open question screened before storage/participant exposure |
| accepted shared-memory notification | Stored phrase re-screened before echoing to its existing recipient; legacy rows do not bypass cloud |
| propose_intro | Authored input checked; current proposal still publishes a fixed redacted snapshot |
| sendHumanMessage | Authorized room text requires cloud; human-only own-view writes retain the local check |
| read/look/solo/card views | Existing owner/member projections remain; these reads do not become a new sharing permission |

Public card publication/settings and arbitrary future text-bearing actions are
separate entry points: the patch does not claim to replace every profile/display
check with async screening. A new forwarding path must use the guard and source
resolver explicitly.

## Source privacy

The resolver checks explicit references and exact known text even when sourceRefs
are omitted. It indexes sender event receipts, private memory/letter derivations
and participant-visible shared-memory lines/open questions. Every known ancestor
must authorize every target. Existing verified disclosureFactPack grants are
preserved for own-human activity-result references; raw transcript grants are not
inferred from ownership. Source authorization runs before cloud disclosure and
again in the commit pass.

Source resolution uses nine SQL statements, independent of event history length
in the tested 1/121-event fixture. Receipt audiences and historical human membership
are batched with subqueries instead of per-event requests. Shared-memory share locks
are filtered to the sender participant set in SQL. The refreshed patch preserves
upstream wake notifications. Constant statement count does not bound historical row
volume or prove Neon latency; no JSONB participant index is added in this patch.

Limits remain: deterministic whole-text matching does not discover arbitrary
paraphrases, encodings, excerpts of a larger private message, or undeclared source
use in previously untracked content. Mandatory provenance/taint or a narrower
sharing product policy needs a separate JL design decision. The patch's canary
results establish tested exact-source and derived-source boundaries, not general
proof that all semantic exfiltration is impossible.

## Authentication, errors and operation

model-armor-runtime composes the existing adapter with @vercel/oidc and WIF. The
patch adds server-side variable names to .env.example; operators still must set
up the real project/template/provider/IAM according to
[deployment instructions](MODEL_ARMOR_DEPLOYMENT.md). No keys or real credentials
are included. Unconfigured, unauthorized, incomplete or timed-out screening cannot
produce an outward delivery. Own-view reads/solo actions remain available.

Seven fixed Model Armor API errors and retryable flags are added to contracts,
HTTP status mapping and the client message dictionary. Transient failures roll back
request admission, allowing the same key to retry. Terminal human cloud blocks
complete their receipt, preserving identical same-key replay. Model Armor block
never creates a confirmable pending record. Old v0 pending messages do not silently
acquire the new cloud policy; they must expire or be explicitly retired by the
operator. Pending text is restricted application state, not an audit payload.

Vitest's new setup mocks only the runtime cloud seam for unit/service tests;
production imports no test setup and has no fail-open flag. The separate opt-in
cloud suite still uses the real adapter and is not intercepted by this mock.
Application guards emit no raw content logs or raw cloud error bodies. Google and
Vercel telemetry settings still need deployment-side review.

## Verification and review

See [delivery verification receipt](MODEL_ARMOR_DELIVERY_RESULTS.md) for final
commands/counts. The patch passes git apply --check on the actual Ruize branch;
shared paths were separately compared against main to verify they were not applied.

Independent review found three material issues: missing shared-memory sources,
loss of approved activity-result disclosure grants, and human blocked receipts left
pending. Regression tests first reproduced each issue and then passed after fixes.
Additional regressions cover unsupported outer transactions, old phrase echoes,
tampered activity-confirmation audiences and private rollback-error metadata.

Real Google Cloud and Vercel OIDC end-to-end tests were not run: no authorized
staging project/template/provider credentials were supplied. A separate JL branch
must apply the patch, run green CI and the live/Vercel checks before rollout. The
real branch's delivery status remains **adapter/guard ready, integration unapplied**.
